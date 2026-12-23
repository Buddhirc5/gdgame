import RAPIER from '@dimforge/rapier3d-compat/rapier.es.js'
import { PARTS, SEAT_PELVIS } from './rig.js'
import { LENGTH, ROAD, height, place, centre, heading } from './level.js'
export const DT = 1 / 120
const V = (x, y, z) => ({ x, y, z }), add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z), mul = (a, k) => V(a.x * k, a.y * k, a.z * k)
export const len = a => Math.hypot(a.x, a.y, a.z), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
export const qmul = (a, b) => ({ x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z })
export const qinv = q => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w })
export const rot = (q, v) => { const t = mul(cross(q, v), 2); return add(add(v, mul(t, q.w)), cross(q, t)) }
const yaw = a => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) })
const arc = (a, b) => { const u = mul(a, 1 / len(a)), v = mul(b, 1 / len(b)), c = cross(u, v), w = 1 + dot(u, v), n = Math.hypot(c.x, c.y, c.z, w); return { x: c.x / n, y: c.y / n, z: c.z / n, w: w / n } }
const A = p => V(p[0], p[1], p[2])
const group = (is, hits) => (is << 16) | hits
const WORLD = 1, TRUCK = 2, SOFA = 4, GRAN = 8, PROP = 16, SLAB = 32, RAY = 64

export const TRUCK_SPEC = { wheels: [[1.38, .76], [1.38, -.76], [-1.32, .76], [-1.32, -.76]], radius: .39, rackTop: 1.88, mass: 1750 }
export const SOFA_SPEC = { w: 1.72, d: .84, seat: .43, back: .84, x: -.95 } // sits across the rack, facing backwards

export const ready = () => RAPIER.init()
export class Sim {
  constructor(props = []) {
    const w = this.world = new RAPIER.World(V(0, -9.81, 0)); w.timestep = DT; w.integrationParameters.numSolverIterations = 8
    this.time = 0; this.travel = 0; this.tea = 1; this.state = 'ready'; this.events = []; this.grip = 1; this.airTime = 0; this.jolt = 0
    this.ground(); this.truck(); this.sofa(); this.gran(); this.props(props)
    for (let i = 0; i < 150; i++) this.step({ park: 1 }) // settle onto springs and cushions
    this.time = 0; this.tea = 1; this.events.length = 0; this.state = 'ready'
  }
  strip(d0, d1, nd, s0, s1, step, friction, is = WORLD, hits = 0xffff & ~TRUCK) {
    const ns = Math.ceil((s1 - s0) / step), v = new Float32Array((ns + 1) * (nd + 1) * 3), t = new Uint32Array(ns * nd * 6); let k = 0
    for (let i = 0; i <= ns; i++) for (let j = 0; j <= nd; j++) { const s = s0 + i * step, d = d0 + (d1 - d0) * j / nd, x = centre(s) + d / Math.cos(heading(s)); v[k++] = x; v[k++] = height(x, s); v[k++] = -s }
    k = 0; for (let i = 0; i < ns; i++) for (let j = 0; j < nd; j++) { const a = i * (nd + 1) + j, b = a + nd + 1; t[k++] = a; t[k++] = a + 1; t[k++] = b; t[k++] = b; t[k++] = a + 1; t[k++] = b + 1 }
    this.world.createCollider(RAPIER.ColliderDesc.trimesh(v, t).setFriction(friction).setCollisionGroups(group(is, hits)))
  }
  ground() {
    // fine mesh for wheels and falling furniture, a coarse one for the heavy chassis (much cheaper)
    this.strip(-7.2, 7.2, 40, -30, LENGTH + 40, .33, .95); this.strip(-70, -7.2, 24, -30, LENGTH + 40, 3, .9, WORLD, 0xffff); this.strip(7.2, 70, 24, -30, LENGTH + 40, 3, .9, WORLD, 0xffff)
    this.strip(-7.2, 7.2, 6, -30, LENGTH + 40, 2, .6, SLAB, TRUCK)
  }
  truck() {
    const p = place(0, 2), b = this.car = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y + .12, p.z).setRotation(yaw(Math.PI / 2 - p.yaw)).setCanSleep(false).setAngularDamping(.35).setLinearDamping(.02).setCcdEnabled(true))
    const box = (x, y, z, hx, hy, hz, dens, fr = .5) => this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setDensity(dens).setFriction(fr).setCollisionGroups(group(TRUCK, 0xffff)), b)
    const c = box(0, .74, 0, 2.2, .22, .86, 1); c.setMassProperties(TRUCK_SPEC.mass, V(.05, .5, 0), V(720, 2700, 2500), { x: 0, y: 0, z: 0, w: 1 })
    box(-.7, 1.4, 0, 1.4, .33, .7, .01); box(-.82, 1.87, 0, 1.28, .012, .74, .01, .42)
    for (const z of [-.74, .74]) box(-.82, 1.905, z, 1.28, .04, .016, .01, .4)
    for (const x of [.455, -2.095]) box(x, 1.905, 0, .016, .04, .74, .01, .4)
    const v = this.vehicle = this.world.createVehicleController(b); v.indexUpAxis = 1; v.setIndexForwardAxis = 0
    TRUCK_SPEC.wheels.forEach(([x, z], i) => {
      v.addWheel(V(x, .74, z), V(0, -1, 0), V(0, 0, 1), .33, TRUCK_SPEC.radius)
      v.setWheelSuspensionStiffness(i, 34); v.setWheelSuspensionCompression(i, 1.7); v.setWheelSuspensionRelaxation(i, 1.9); v.setWheelMaxSuspensionTravel(i, .26); v.setWheelMaxSuspensionForce(i, 40000)
      v.setWheelFrictionSlip(i, 1.7); v.setWheelSideFrictionStiffness(i, .85)
    })
    this.wheels = TRUCK_SPEC.wheels.map(() => ({ spin: 0, steer: 0, drop: .3, contact: true })); this.steer = 0; this.speed = 0
  }
  toCar(p) { return rot(qinv(this.car.rotation()), sub(p, this.car.translation())) }
  sofa() {
    const S = SOFA_SPEC, q = qmul(this.car.rotation(), yaw(-Math.PI / 2)), o = add(this.car.translation(), rot(this.car.rotation(), V(S.x, TRUCK_SPEC.rackTop + .02, 0)))
    const b = this.couch = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(o.x, o.y, o.z).setRotation(q).setCanSleep(false).setAngularDamping(.6).setCcdEnabled(true))
    const box = (x, y, z, hx, hy, hz, m, fr = 1.0) => this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setMass(m).setFriction(fr).setCollisionGroups(group(SOFA, 0xffff)), b)
    box(0, .2, 0, .72, .2, S.d / 2 - .02, 30, .42); box(0, S.seat - .03, .06, S.w / 2 - .16, .03, S.d / 2 - .1, 3, 1.3); box(0, .6, -S.d / 2 + .12, S.w / 2 - .06, .25, .1, 7, 1)
    for (const k of [-1, 1]) box(k * (S.w / 2 - .09), .5, 0, .09, .12, S.d / 2 - .05, 3, 1)
  }
  gran() {
    this.parts = {}; const cq = this.couch.rotation(), co = this.couch.translation()
    for (const d of PARTS) {
      const a = A(d.a), b = A(d.b), dir = sub(b, a), L = len(dir), q0 = arc(dir, A(d.dir)), par = this.parts[d.p]
      const local = par ? add(par.pos0, rot(par.q0, sub(a, A(par.d.a)))) : V(0, SOFA_SPEC.seat + SEAT_PELVIS + .01, -.02)
      const q = qmul(cq, q0), o = add(co, rot(cq, local))
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(o.x, o.y, o.z).setRotation(q).setCanSleep(false).setLinearDamping(.05).setAngularDamping(1.2).setCcdEnabled(d.n === 'chest' || d.n === 'head'))
      const I = d.m * (L * L / 5 + d.r * d.r * .5) // a little rounder than a real limb: keeps thin arms stable
      const half = Math.max(.01, L / 2 - d.r * .35), mid = mul(dir, .5)
      // legs, arms and torso never fight each other, only the sofa, truck and world
      this.world.createCollider(RAPIER.ColliderDesc.capsule(half, d.r).setTranslation(mid.x, mid.y, mid.z).setRotation(arc(V(0, 1, 0), dir)).setMassProperties(d.m, V(0, 0, 0), V(I, I, I), { x: 0, y: 0, z: 0, w: 1 }).setFriction(d.n === 'pelvis' || d.n.startsWith('thigh') ? 1.2 : .7).setRestitution(.12).setCollisionGroups(group(GRAN, 0xffff & ~GRAN)), body)
      const part = this.parts[d.n] = { d, body, q0, pos0: local, inertia: I }
      if (par) { part.rel = qmul(qinv(par.q0), q0); part.par = par; const an = sub(a, A(par.d.a)); this.world.createImpulseJoint(RAPIER.JointData.spherical(an, V(0, 0, 0)), par.body, body, true).setContactsEnabled(false) }
    }
    this.inertiaFix()
  }
  inertiaFix() { this.muscle = 1; this.seat = V(0, SOFA_SPEC.seat + SEAT_PELVIS, -.02); this.seated = true }
  props(list) {
    this.loose = list.map(p => {
      const b = this.world.createRigidBody((p.fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic().setSleeping(true).setAngularDamping(.4)).setTranslation(p.x, p.y + (p.h || 0) / 2 + .01, p.z).setRotation(yaw(p.yaw || 0)))
      const c = p.r ? RAPIER.ColliderDesc.cylinder(p.h / 2, p.r) : RAPIER.ColliderDesc.cuboid(p.w / 2, p.h / 2, p.l / 2)
      if (!p.fixed) c.setMass(p.m || 8); this.world.createCollider(c.setFriction(.7).setRestitution(.15).setCollisionGroups(group(PROP, 0xffff)), b); return { p, b }
    })
  }
  muscles() { // she actively holds her posture: critically damped springs at every joint
    const k0 = this.muscle
    for (const n in this.parts) {
      const c = this.parts[n]; if (!c.par) continue
      const q = c.body.rotation(), e = qmul(qmul(c.par.body.rotation(), c.rel), qinv(q)), s = e.w < 0 ? -1 : 1, w = c.d.w * (this.seated ? 1 : .55)
      const wr = sub(c.body.angvel(), c.par.body.angvel()), I = c.inertia, k = I * w * w * 2 * s * k0, d = I * w * 1.7 * Math.max(.25, k0)
      const t = V((e.x * k - wr.x * d) * DT, (e.y * k - wr.y * d) * DT, (e.z * k - wr.z * d) * DT)
      c.body.applyTorqueImpulse(t, true); c.par.body.applyTorqueImpulse(mul(t, -1), true)
    }
    if (!this.seated) return
    // bottom wedged into the cushion, one hand on the armrest: a springy hold that can fail
    const P = this.parts.pelvis.body, cq = this.couch.rotation(), tgt = add(this.couch.translation(), rot(cq, this.seat)), e = sub(tgt, P.translation()), dist = len(e)
    const r = sub(P.translation(), this.couch.translation()), vs = add(this.couch.linvel(), cross(this.couch.angvel(), r)), rv = sub(vs, P.linvel())
    let f = add(mul(e, 4600), mul(rv, 260)); const m = len(f), cap = 470; if (m > cap) f = mul(f, cap / m)
    P.applyImpulse(mul(f, DT), true); this.couch.applyImpulseAtPoint(mul(f, -DT), P.translation(), true)
    const eq = qmul(qmul(cq, this.parts.pelvis.q0), qinv(P.rotation())), s = eq.w < 0 ? -1 : 1, wr = sub(this.couch.angvel(), P.angvel()), t = V((eq.x * 260 * s + wr.x * 16) * DT, (eq.y * 260 * s + wr.y * 16) * DT, (eq.z * 260 * s + wr.z * 16) * DT)
    P.applyTorqueImpulse(t, true); this.couch.applyTorqueImpulse(mul(t, -1), true)
    this.grip += ((1 - Math.min(1, dist / .3)) - this.grip) * .2
    if (dist > .3) { this.seated = false; this.muscle = .35; this.emit('offseat') }
  }
  emit(type, data) { this.events.push({ type, t: this.time, ...data }) }
  step({ gas = 0, brake = 0, steer = 0, hand = 0, park = 0 }) {
    const car = this.car, v = this.vehicle, q = car.rotation(), fwd = rot(q, V(1, 0, 0)), up = rot(q, V(0, 1, 0)), vel = car.linvel(), sp = this.speed = dot(vel, fwd), done = this.state === 'fail' || this.state === 'win'
    if (done) { gas = 0; brake = this.state === 'win' ? 1 : .55; steer *= .5 }
    const maxSteer = .56 / (1 + Math.abs(sp) * .085); this.steer += (steer * maxSteer - this.steer) * Math.min(1, DT * 7)
    let engine = 0, stop = 0
    if (gas > 0) engine = gas * (sp < 0 ? 5200 : 5000 * Math.max(0, 1 - sp / 27))
    if (brake > 0) { if (sp > .7 || done) stop = brake * 62; else engine = -brake * 2900 * Math.max(0, 1 + sp / 6) }
    if (!gas && !brake) stop = 3.2
    if (park || (this.state === 'ready' && !gas && !brake)) { stop = 90; engine = 0 }
    for (let i = 0; i < 4; i++) { v.setWheelEngineForce(i, engine / 4); v.setWheelBrake(i, stop * (i < 2 ? 1.15 : .85) + (hand && i > 1 ? 70 : 0)); if (i < 2) v.setWheelSteering(i, this.steer) }
    v.updateVehicle(DT, undefined, group(RAY, WORLD | PROP))
    car.applyImpulse(mul(vel, -.55 * len(vel) * DT), true)
    this.muscles(); this.world.step()
    let air = true
    for (let i = 0; i < 4; i++) { const w = this.wheels[i]; w.contact = v.wheelIsInContact(i); w.drop = v.wheelSuspensionLength(i) ?? .33; w.steer = v.wheelSteering(i) ?? 0; w.spin += sp / TRUCK_SPEC.radius * DT; if (w.contact) air = false }
    if (this.state === 'ready' && (gas || Math.abs(sp) > .6)) this.state = 'drive'
    if (air) this.airTime += DT; else { if (this.airTime > .28) this.emit('land', { air: this.airTime }); this.airTime = 0 }
    // what she feels
    const nv = car.linvel(), acc = mul(sub(nv, vel), 1 / DT), feel = Math.hypot(acc.x, acc.z) * .6 + Math.abs(acc.y); this.jolt += (feel - this.jolt) * .08; this.peak = Math.max((this.peak || 0) * .985, this.jolt)
    if (this.state === 'drive') {
      this.time += DT; const p = car.translation(); this.travel = -p.z
      if (this.jolt > 4.2) this.tea = Math.max(0, this.tea - (this.jolt - 4.2) * .021 * DT)
      const g = this.parts.pelvis.body.translation(), rel = this.toCar(g), h = g.y - height(g.x, -g.z)
      if (!this.seated && (h < .5 || rel.y < 1.2)) { this.state = 'fail'; this.emit('fail', { why: 'gran' }) }
      else if (up.y < .25) { this.flip = (this.flip || 0) + DT; if (this.flip > .7) { this.seated = false; this.muscle = .35; this.state = 'fail'; this.emit('fail', { why: 'flip' }) } } else this.flip = 0
      if (this.state === 'drive' && this.travel > LENGTH - 12) { this.state = 'win'; this.emit('win') }
    } else if (this.state === 'fail') this.muscle += (.12 - this.muscle) * DT * 2
  }
}
