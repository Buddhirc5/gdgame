// Truck, sofa and grandma: draws whatever pose the simulation (or the replay) says.
import * as THREE from 'three'
import { PARTS } from './rig.js'
const V3 = THREE.Vector3, Q = THREE.Quaternion
export function buildActors(scene, { glb, tex }) {
  const paint = { Paint: m => Object.assign(new THREE.MeshPhysicalMaterial({ color: 0x23585c, metalness: .15, roughness: .42, clearcoat: 1, clearcoatRoughness: .09, envMapIntensity: 1.1 })), Cream: () => new THREE.MeshPhysicalMaterial({ color: 0xd9cfb8, roughness: .45, clearcoat: .9, clearcoatRoughness: .12 }), Glass: () => new THREE.MeshPhysicalMaterial({ color: 0x0d1412, roughness: .03, transparent: true, opacity: .55, envMapIntensity: 1.6 }), Chrome: () => new THREE.MeshStandardMaterial({ color: 0xbdbdb8, metalness: 1, roughness: .17 }), Taillight: () => new THREE.MeshStandardMaterial({ color: 0x7a0806, roughness: .2, emissive: 0xff1208, emissiveIntensity: .25 }) }, made = {}
  const T = glb.truck.scene; T.updateMatrixWorld(true); const body = T.getObjectByName('TruckBody'), wheel = T.getObjectByName('Wheel')
  T.traverse(o => { if (!o.isMesh) return; const n = o.material.name; if (paint[n]) o.material = made[n] ||= paint[n](); o.castShadow = n !== 'Glass'; o.receiveShadow = true })
  const dust = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat dn=n3(vOP*5.)*.5+n3(vOP*17.)*.3+n3(vOP*60.)*.2;float du=(1.-smoothstep(.3,1.0,vOP.y+(dn-.5)*.5))*.34+smoothstep(.62,.8,dn)*.05;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.27,.2),du);roughnessFactor=mix(roughnessFactor,.95,du);').replace('#include <clearcoat_pars_fragment>', '#include <clearcoat_pars_fragment>') }
  for (const n of ['Paint', 'Cream']) if (made[n]) made[n].onBeforeCompile = dust
  const car = new THREE.Group(); body.parent.remove(body); body.position.set(0, 0, 0); car.add(body); scene.add(car)
  const wheels = [0, 1, 2, 3].map(i => { const steer = new THREE.Group(), spin = new THREE.Group(), w = wheel.clone(); w.position.set(0, 0, 0); if (i % 2 === 1) w.rotation.y += Math.PI; spin.add(w); steer.add(spin); car.add(steer); return { steer, spin, side: i % 2 ? -1 : 1 } }); wheel.parent.remove(wheel)
  const sofa = new THREE.Group(); { const s = glb.sofa.scene; s.position.y = .012; s.position.z = .03; s.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true } }); sofa.add(s) } scene.add(sofa)

  const G = glb.gran.scene; G.updateMatrixWorld(true); scene.add(G); const bones = {}, faces = []
  G.traverse(o => { if (o.isBone) bones[o.name] = o; if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; const m = o.material, n = m.name; if (o.morphTargetDictionary) faces.push(o); m.metalness = 0; m.transparent = false; m.depthWrite = true; m.alphaTest = 0
    if (n.includes('body')) { m.roughness = .56; m.envMapIntensity = .85; if (m.map) m.map.anisotropy = 8; m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.5);outgoingLight+=diffuseColor.rgb*vec3(.5,.16,.09)*rim*.55;\n#include <opaque_fragment>') } }
    else if (n.includes('hair')) { m.roughness = .55; m.alphaTest = .35; m.transparent = false; m.side = 2; m.color.setRGB(.93, .93, .95) }
    else if (n.includes('sweater')) { m.roughness = .95; m.color.setRGB(.95, .8, .74); m.side = 2 } else if (n.includes('skirt')) { m.roughness = .9; m.side = 2 }
    else if (n.includes('glasses')) { m.roughness = .22; m.transparent = false } else if (n.includes('high-poly')) { m.roughness = .08 } else if (n.includes('eyelash') || n.includes('eyebrow')) { m.transparent = true; m.alphaTest = 0; m.depthWrite = false; o.castShadow = false } })
  const order = PARTS.map(d => ({ d, bone: bones[d.bone], rest: bones[d.bone].getWorldQuaternion(new Q()), head: new V3(...d.a) }))
  const headRest = bones.head.quaternion.clone(), headFwd = bones.head.getWorldQuaternion(new Q()).invert()
  const pq = new Q(), tq = new Q(), tp = new V3(), root = order[0].bone
  // the teacup, held in her left hand
  const cup = new THREE.Group(); { let c; glb.tea.scene.traverse(o => { if (o.name.startsWith('tea_set_01_cup_small_01')) c ||= o }); const m = c.clone(true); m.position.set(0, 0, 0); m.scale.multiplyScalar(1.25); m.traverse(o => { if (o.isMesh) o.castShadow = true }); cup.add(m); const t = new THREE.Mesh(new THREE.CircleGeometry(.052, 24).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x6b2f0c, roughness: .04, clearcoat: 1 })); cup.add(t); cup.userData.tea = t } scene.add(cup)
  const hand = bones.hand_r, morph = { scream: 0, grumpy: .3, smile: 0, blink: 0, talk: 0 }
  // fingers curled so she isn't sitting with a stiff open palm
  for (const s of ['l', 'r']) for (const f of ['index', 'middle', 'ring', 'pinky']) for (const [i, a] of [['01', .5], ['02', .75], ['03', .45]]) { const b = bones[`${f}_${i}_${s}`]; if (b) { const e = b.getWorldQuaternion(new Q()), axis = new V3(0, 0, s === 'l' ? -1 : 1).applyQuaternion(e.clone().invert()); b.quaternion.multiply(new Q().setFromAxisAngle(axis.normalize(), a)) } }
  return {
    car, sofa, gran: G, cup, bones, morph, brake: made.Taillight,
    pose(f) { // f: { car:[x,y,z,qx..], sofa, parts:[...], wheels:[steer,spin,drop]*4 }
      car.position.fromArray(f, 0); car.quaternion.fromArray(f, 3); sofa.position.fromArray(f, 7); sofa.quaternion.fromArray(f, 10)
      let k = 14; const W = [[1.38, .76], [1.38, -.76], [-1.32, .76], [-1.32, -.76]]
      for (let i = 0; i < 4; i++, k += 3) { const w = wheels[i]; w.steer.position.set(W[i][0], .74 - f[k + 2], W[i][1]); w.steer.rotation.y = f[k]; w.spin.rotation.z = -f[k + 1] }
      for (const p of order) {
        tp.fromArray(f, k); tq.fromArray(f, k + 3).multiply(p.rest); k += 7
        if (p.bone === root) { p.bone.parent.updateWorldMatrix(true, false); p.bone.position.copy(p.bone.parent.worldToLocal(tp)) }
        p.bone.parent.updateWorldMatrix(true, false); p.bone.parent.getWorldQuaternion(pq); p.bone.quaternion.copy(pq.invert().multiply(tq)); p.bone.updateWorldMatrix(false, false)
      }
    },
    // she watches you. Neck turns as far as a neck should, never further
    watch(target, w) { const h = bones.head; h.quaternion.copy(headRest); h.updateWorldMatrix(true, false); if (w < .01) return; h.getWorldQuaternion(tq); h.getWorldPosition(tp); const face = new V3(0, 0, 1).applyQuaternion(tq.clone().multiply(headFwd)), dir = target.clone().sub(tp).normalize(), a = face.angleTo(dir), lim = .95; if (a < .001) return; const r = new Q().setFromUnitVectors(face, dir), k = Math.min(1, lim / a) * w; r.slerpQuaternions(new Q(), r.clone(), k); h.parent.getWorldQuaternion(pq); h.quaternion.copy(pq.invert().multiply(r.multiply(tq))) },
    holdCup(level) { hand.updateWorldMatrix(true, false); hand.getWorldPosition(tp); const c = sofa.quaternion; cup.position.copy(tp).add(new V3(.0, .035, .075).applyQuaternion(c)); cup.quaternion.copy(c); cup.userData.tea.position.y = .016 + .05 * level; cup.userData.tea.visible = level > .03 },
    face(dt, want) { for (const k in morph) morph[k] += ((want[k] || 0) - morph[k]) * Math.min(1, dt * (k === 'blink' ? 40 : 14)); for (const m of faces) for (const k in morph) { const i = m.morphTargetDictionary[k]; if (i !== undefined) m.morphTargetInfluences[i] = morph[k] } }
  }
}
export function snapshot(sim, out) {
  let k = 0; const put = b => { const t = b.translation(), r = b.rotation(); out[k++] = t.x; out[k++] = t.y; out[k++] = t.z; out[k++] = r.x; out[k++] = r.y; out[k++] = r.z; out[k++] = r.w }
  put(sim.car); put(sim.couch); for (const w of sim.wheels) { out[k++] = w.steer; out[k++] = w.spin; out[k++] = w.drop } for (const d of PARTS) put(sim.parts[d.n].body); return out
}
export const FRAME = 14 + 12 + PARTS.length * 7
export function blend(a, b, t, out) {
  const quat = i => { let d = 0; for (let j = 0; j < 4; j++) d += a[i + j] * b[i + j]; const s = d < 0 ? -1 : 1; let n = 0; for (let j = 0; j < 4; j++) { out[i + j] = a[i + j] * (1 - t) + b[i + j] * s * t; n += out[i + j] ** 2 } n = 1 / Math.sqrt(n); for (let j = 0; j < 4; j++) out[i + j] *= n }
  for (let i = 0; i < FRAME; i++) out[i] = a[i] + (b[i] - a[i]) * t
  quat(3); quat(10); for (let p = 0; p < PARTS.length; p++) quat(26 + p * 7 + 3); return out
}
