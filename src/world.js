// The street: everything you see that isn't the truck, the sofa or grandma.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { LENGTH, ROAD, WALK, COBBLES, BUMPS, HOLES, BRIDGE, height, centre, heading, place, noise, roadHeight } from './level.js'

let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const M4 = THREE.Matrix4, V3 = THREE.Vector3, Q = THREE.Quaternion, UP = new V3(0, 1, 0)
export const SUN = new V3(.52, .56, .62).normalize()

// Physical objects the sim needs to know about (pure data; built before the visuals)
export function layout() {
  seed = 11; const L = { houses: [], trees: [], shrubs: [], lamps: [], poles: [], bins: [], bags: [], boxes: [], cars: [], barriers: [], hydrants: [], planters: [], chairs: [], posts: [], drives: [] }
  const flat = (d, s, r) => { let y = -1e9; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) y = Math.max(y, place(d + a * r, s + b * r).y); return y }
  for (const side of [-1, 1]) {
    for (let s = side > 0 ? 24 : 34, i = 0; s < LENGTH - 60; s += 25 + rnd() * 7, i++) {
      if (Math.abs(s - BRIDGE.s) < 26) continue
      const kind = 'abc'[(i * 2 + (side > 0 ? 0 : 1) + (rnd() > .7 ? 1 : 0)) % 3], d = side * (WALK + 9.5 + rnd() * 2.5), p = place(d, s); p.y = flat(d + side * 3, s, 5) - .12
      L.houses.push({ ...p, kind, rot: -p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2), hue: Math.floor(rnd() * 8), roof: rnd() })
      const ds = s + (kind === 'b' ? 4 * side : 6.5 * side); L.drives.push({ side, s: ds }); L.posts.push(place(side * (WALK - .35), ds - 2.2 * side))
      if (rnd() > .55) { const c = place(side * (WALK + 4.6), ds); L.cars.push({ ...c, yaw: -c.yaw + Math.PI / 2 * side + (rnd() - .5) * .08 }) }
      if (rnd() > .35) L.bins.push(place(side * (WALK - .55), ds + 2.4)); if (rnd() > .5) L.bags.push(place(side * (WALK - .7), ds + 3.2))
      for (let k = 0; k < 5; k++) L.shrubs.push({ ...place(side * (WALK + 6.2 + rnd() * 1.4), s - 6 + k * 2.6 + rnd()), sc: .7 + rnd() * .6, rot: rnd() * 6 })
    }
    for (let s = 14; s < LENGTH - 24; s += 17 + rnd() * 10) if (Math.abs(s - BRIDGE.s) > 12) L.trees.push({ ...place(side * (WALK + 1.6 + rnd() * 1.6), s), k: rnd() > .5 ? 'a' : 'b', sc: .8 + rnd() * .45, rot: rnd() * 6 })
    for (let s = 0; s < LENGTH + 60; s += 7) { const o = 30 + rnd() * 60; L.trees.push({ ...place(side * (WALK + o), s), k: rnd() > .5 ? 'a' : 'b', sc: 1 + rnd() * .8, rot: rnd() * 6, far: 1 }) }
  }
  for (let s = 20, i = 0; s < LENGTH - 10; s += 36, i++) L.lamps.push({ ...place((i % 2 ? 1 : -1) * (ROAD + .5), s), side: i % 2 ? 1 : -1 })
  for (let s = -20; s < LENGTH + 30; s += 38) L.poles.push(place(-(WALK + .55), s))
  for (const s of [61, 170, 291, 430, 602]) L.hydrants.push(place(ROAD + .6, s))
  for (let i = 0; i < 5; i++) L.barriers.push({ ...place(-3.1 - i * .12, 98 + i * 3.2) })
  for (const [d, s] of [[2.9, 150], [3.2, 151], [-3.0, 268], [-3.3, 269], [2.7, 414], [3.1, 415], [2.4, 414.6], [-2.9, 532], [3.0, 611], [3.3, 612.2]]) L.boxes.push({ ...place(d, s), rot: rnd() * 3 })
  for (const x of [-6.2, -4.6, 4.6, 6.2]) L.planters.push(place(x, LENGTH - 3)); for (let i = 0; i < 6; i++) L.chairs.push({ ...place((i % 2 ? 1 : -1) * (5 + rnd() * 1.4), LENGTH - 16 - i * 1.7), rot: rnd() * 6 })
  const P = []
  L.bins.forEach(p => P.push({ kind: 'bin', ...p, r: .28, h: .9, m: 9 })); L.bags.forEach(p => P.push({ kind: 'bag', ...p, r: .23, h: .5, m: 4 })); L.boxes.forEach(p => P.push({ kind: 'box', ...p, yaw: p.rot, w: .38, h: .34, l: .5, m: 2 })); L.chairs.forEach(p => P.push({ kind: 'chair', ...p, yaw: p.rot, w: .55, h: .8, l: .55, m: 3 }))
  L.cars.forEach(p => P.push({ kind: 0, ...p, w: 1.8, h: 1.3, l: 4.3, fixed: 1 })); L.barriers.forEach(p => P.push({ kind: 0, ...p, yaw: -p.yaw + Math.PI / 2, w: 1.54, h: .83, l: .5, fixed: 1 }))
  L.trees.filter(t => !t.far).forEach(p => P.push({ kind: 0, ...p, r: .2, h: 3, fixed: 1 })); L.lamps.concat(L.poles).forEach(p => P.push({ kind: 0, ...p, r: .1, h: 3.5, fixed: 1 })); L.hydrants.forEach(p => P.push({ kind: 0, ...p, r: .15, h: .8, fixed: 1 })); L.posts.forEach(p => P.push({ kind: 0, ...p, r: .07, h: 1.1, fixed: 1 }))
  L.houses.forEach(p => P.push({ kind: 0, x: p.x, y: p.y, z: p.z, yaw: p.rot, w: 9, h: 6, l: 6, fixed: 1 }))
  L.props = P; return L
}

export function buildWorld(scene, assets, L, q) {
  const { tex, glb } = assets, sun = SUN, root = new THREE.Group(); scene.add(root)
  const std = (k, rep, o = {}) => new THREE.MeshStandardMaterial({ map: tex(k + '_c', rep, true), normalMap: tex(k + '_n', rep), roughnessMap: tex(k + '_r', rep), ...o })
  const mesh = (g, m, cast = false, recv = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; root.add(o); return o }

  // --- ribbons that follow the road
  const ribbon = (cols, s0, s1, step, uvk, lift = 0, tint) => {
    const n = Math.ceil((s1 - s0) / step), c = cols.length, p = new Float32Array((n + 1) * c * 3), u = new Float32Array((n + 1) * c * 2), col = tint && new Float32Array((n + 1) * c * 3), ix = []; let k = 0
    for (let i = 0; i <= n; i++) for (let j = 0; j < c; j++, k++) { const s = s0 + (s1 - s0) * i / n, d = cols[j], x = centre(s) + d / Math.cos(heading(s)); p.set([x, height(x, s) + lift, -s], k * 3); u.set([d * uvk, s * uvk], k * 2); if (tint) col.set(tint(d, s, x), k * 3) }
    for (let i = 0; i < n; i++) for (let j = 0; j < c - 1; j++) { const a = i * c + j, b = a + c; ix.push(a, a + 1, b, b, a + 1, b + 1) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); if (tint) g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(ix), 1) : ix); g.computeVertexNormals(); return g
  }
  const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n)
  const roadCols = range(-ROAD, ROAD, q.high ? 40 : 28)
  const wear = (d, s) => { // tyre tracks, stains and dark broken edges inside the potholes
    let v = .93 + noise(d * .7, s * .13) * .2 - .1 * Math.exp(-Math.pow((Math.abs(Math.abs(d) - 2) - .78) / .3, 2)) - .12 * Math.pow(Math.abs(d) / ROAD, 6)
    for (const h of HOLES) { const a = Math.hypot(d - h.d, s - h.s) / h.r; if (a < 1.25) v *= a < .8 ? .5 : .5 + .5 * Math.min(1, (a - .8) / .45) }
    return [v, v * .99, v * .97]
  }
  const asphalt = std('asphalt', 1, { vertexColors: true, roughness: 1, normalScale: new THREE.Vector2(1.2, 1.2) }), cobble = std('cobble', 1, { vertexColors: true, normalScale: new THREE.Vector2(1.6, 1.6) })
  const rs = q.high ? .3 : .42, cut = [-40, 120, 240, 360, COBBLES[0]]; for (let i = 0; i < 4; i++) mesh(ribbon(roadCols, cut[i], cut[i + 1], rs, .3, 0, wear), asphalt)
  mesh(ribbon(roadCols, COBBLES[0], COBBLES[1], .3, .38, 0, wear), cobble); mesh(ribbon(roadCols, COBBLES[1], LENGTH + 30, .24, .3, 0, wear), asphalt)
  const paint = new THREE.MeshStandardMaterial({ color: 0xcfcabb, roughness: .75, map: tex('plaster_c', 1, true), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), yellow = paint.clone(); yellow.color.set(0xd9a21b)
  const dash = [], edge = []; for (let s = -30; s < LENGTH - 6; s += 7) if (!(s + 3 > COBBLES[0] && s < COBBLES[1])) dash.push(ribbon([-.065, .065], s, s + 2.8, .4, .5, .006))
  for (const d of [-3.72, 3.72]) edge.push(ribbon([d - .05, d + .05], -40, COBBLES[0], .5, .5, .006), ribbon([d - .05, d + .05], COBBLES[1], LENGTH - 8, .5, .5, .006)); mesh(mergeGeometries([...dash, ...edge]), paint)
  const st = []; for (const b of BUMPS) for (let i = -4; i < 4; i++) st.push(ribbon([i * .95 + .08, i * .95 + .55], b.s - b.w, b.s + b.w, .1, .5, .007)); mesh(mergeGeometries(st), yellow)
  const slab = std('concrete', 1, { roughness: 1 }), kerbs = []
  for (const k of [-1, 1]) { const c = [ROAD - .01, ROAD + .03, ROAD + .13, ROAD + .3, WALK - .02, WALK + .06].map(v => v * k); kerbs.push(ribbon(k > 0 ? c : c.reverse(), -40, LENGTH + 30, .5, .42)) } mesh(mergeGeometries(kerbs), slab)
  const drv = []; for (const { side, s } of L.drives) { const w = []; for (let i = 0; i <= 6; i++) w.push(side * (WALK - .02 + i * 1.75)); drv.push(ribbon(side > 0 ? w : w.reverse(), s - 1.6, s + 1.6, .8, .42, .03)) } mesh(mergeGeometries(drv), slab)

  // --- lawns and hills
  const far = [0, .6, 1.4, 2.6, 4, 6, 8.5, 11, 14, 18, 23, 29, 36, 45, 58, 76, 100, 135, 180, 240], green = (d, s, x) => { const n = noise(x * .06, s * .06), m = noise(x * .9, s * .9), a = Math.max(0, Math.abs(d) - 40) / 200; return [.40 + n * .15 + m * .07, .57 + n * .10 + m * .06, .24 + n * .05 + a * .08] }
  const lawnM = std('grass', 1, { vertexColors: true, roughness: 1, normalScale: new THREE.Vector2(.8, .8) }), lawns = []
  lawnM.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 g1=texture2D(map,vMapUv),g2=texture2D(map,vMapUv*.173+.37);float gl=dot(mix(g1,g2,.45).rgb,vec3(.33));diffuseColor.rgb*=mix(vec3(gl*1.15),mix(g1,g2,.4).rgb,.45);') }
  for (const k of [-1, 1]) { const c = far.map(v => (WALK + .02 + v) * k); lawns.push(ribbon(k > 0 ? c : c.reverse(), -120, LENGTH + 260, 2, .32, 0, green)) } mesh(mergeGeometries(lawns), lawnM)
  mesh(ribbon(range(-WALK - .1, WALK + .1, 6), LENGTH + 29, LENGTH + 260, 3, .32, 0, green), lawnM)

  // --- houses, merged per material so forty homes cost about fifteen draw calls
  const board = (() => { const c = document.createElement('canvas'); c.width = 8; c.height = 256; const x = c.getContext('2d'); for (let i = 0; i < 8; i++) { const g = x.createLinearGradient(0, i * 32, 0, i * 32 + 32); g.addColorStop(0, '#666'); g.addColorStop(.06, '#fff'); g.addColorStop(.88, '#a8a8a8'); g.addColorStop(.9, '#222'); g.addColorStop(1, '#444'); x.fillStyle = g; x.fillRect(0, i * 32, 8, 32) } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, .82); t.anisotropy = 8; return t })()
  const S = (c, r, m = 0, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o })
  const HM = {
    wall: S(0xffffff, .72, 0, { vertexColors: true, bumpMap: board, bumpScale: 2.2, map: tex('plaster_c', .35, true) }), roof: std('roof', .4, { vertexColors: true, roughness: 1 }), trim: S(0xe4dfd3, .6), found: std('concrete', .5), glass: new THREE.MeshPhysicalMaterial({ color: 0x18211f, roughness: .04, metalness: 0, transparent: true, opacity: .42, envMapIntensity: 1.5, specularIntensity: 1 }),
    curtain: S(0xd9cfbb, .95, 0, { side: 2 }), dark: S(0x15120f, 1), door: S(0xffffff, .42, 0, { vertexColors: true }), garage: S(0xd8d3c6, .55), metal: S(0xb48a4a, .3, 1), gutter: S(0xbdb9ae, .5, .3), brick: std('brick', .5), deck: std('wood', .6), sign: S(0x3a0f12, .4), neon: S(0xffe2b0, .4, 0, { emissive: 0xffb45e, emissiveIntensity: 2.6 }), neon2: S(0xffffff, .5, 0, { emissive: 0xffe9c9, emissiveIntensity: .7 })
  }
  const walls = [0xe9e2d0, 0xb9c4c0, 0xd8c39a, 0xa9b48f, 0xc9d3dc, 0xe6d3c4, 0x8fa3ad, 0xf0ece2], doors = [0x7a1f1c, 0x1d3a4a, 0x2f4a33, 0xb0762a], roofs = [0xffffff, 0xb79a86, 0x9aa3ad], bag = {}
  const addHouse = (node, m, h, chunk) => node.traverse(o => { if (!o.isMesh) return; const k = o.material.name, g = o.geometry.clone().applyMatrix4(new M4().multiplyMatrices(m, o.matrixWorld)); for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a)
    if (['wall', 'roof', 'door'].includes(k)) { const c = new THREE.Color(k === 'wall' ? walls[h.hue] : k === 'door' ? doors[h.hue % 4] : roofs[Math.floor((h.roof || 0) * 2.99)]), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)) }
    ;(bag[chunk + '|' + k] ||= []).push(g) })
  const H = glb.houses.scene; H.updateMatrixWorld(true); const pick = n => H.getObjectByName(n)
  for (const h of L.houses) addHouse(pick('house_' + h.kind), new M4().compose(new V3(h.x, h.y, h.z), new Q().setFromAxisAngle(UP, h.rot), new V3(1, 1, 1)), h, Math.floor(-h.z / 180))
  const hs = LENGTH + 13, hp = { x: centre(hs), y: height(centre(hs), hs), z: -hs }; addHouse(pick('hall'), new M4().makeTranslation(hp.x, hp.y, hp.z), { hue: 0 }, 9)
  for (const k in bag) { const m = k.split('|')[1]; mesh(mergeGeometries(bag[k]), HM[m] || HM.trim, !['curtain', 'dark', 'glass', 'neon', 'neon2'].includes(m)) }

  // --- instanced props
  const inst = (src, list, { cast = true, mat, dyn, centre: mid = !0 } = {}) => { const out = []; src.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(src), off = !mid ? new V3() : new V3(-(box.min.x + box.max.x) / 2, dyn ? -(box.min.y + box.max.y) / 2 : 0, -(box.min.z + box.max.z) / 2)
    src.traverse(o => { if (!o.isMesh) return; const m = mat ? mat(o.material) : o.material, im = new THREE.InstancedMesh(o.geometry, m, list.length); im.castShadow = cast; im.receiveShadow = true; const base = new M4().makeTranslation(off.x, off.y, off.z).multiply(o.matrixWorld)
      list.forEach((p, i) => im.setMatrixAt(i, new M4().compose(new V3(p.x, p.y, p.z), new Q().setFromAxisAngle(UP, p.rot || 0), new V3().setScalar(p.sc || 1)).multiply(base))); im.computeBoundingSphere(); im.userData.base = base; root.add(im); out.push(im) }); return out }
  const one = (g, ...names) => { const r = new THREE.Group(); g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh && (!names.length || names.some(n => o.name.startsWith(n) || o.parent.name.startsWith(n)))) { const c = o.clone(); c.applyMatrix4(new M4().copy(o.parent.matrixWorld)); r.add(c) } }); return r }
  const wind = { value: 0 }, leafy = m => { if (!m.name.includes('leaves') && !m.name.includes('shrub')) return m; const c = m.clone(); c.alphaTest = .38; c.transparent = false; c.side = 2; c.roughness = .75; c.metalness = 0; c.color.setRGB(.8, .86, .6); c.envMapIntensity = .75
    c.onBeforeCompile = s => { s.uniforms.wt = wind; s.vertexShader = 'uniform float wt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec3 wp=(instanceMatrix*vec4(position,1.)).xyz;float ws=min(1.,position.y*.25);transformed+=vec3(sin(wt*1.3+wp.x*.7+wp.y),sin(wt*2.1+wp.z)*.4,cos(wt*1.1+wp.z*.6))*.045*ws;\n#endif')
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <opaque_fragment>', `float back=pow(max(0.,dot(normalize(vViewPosition),-normalize((viewMatrix*vec4(${sun.x.toFixed(3)},${sun.y.toFixed(3)},${sun.z.toFixed(3)},0.)).xyz))),3.);outgoingLight+=diffuseColor.rgb*vec3(1.1,1.,.35)*back*.55;\n#include <opaque_fragment>`) }; return c }
  const chunks = (list, size) => Object.values(list.reduce((a, p) => { (a[Math.floor(-p.z / size)] ||= []).push(p); return a }, {}))
  for (const k of ['a', 'b']) { const near = L.trees.filter(t => t.k === k && !t.far), hill = L.trees.filter(t => t.k === k && t.far && (q.high || rnd() > .5)); for (const c of chunks(near, 120)) inst(glb['tree_' + k].scene, c, { mat: leafy }); for (const c of chunks(hill, 160)) inst(one(glb['tree_' + k], 'leaves'), c, { mat: leafy, cast: false, centre: false }) }
  for (const c of chunks(L.shrubs, 150)) inst(one(glb.shrub, 'shrub_02_b'), c, { mat: leafy, cast: q.high })
  const R = p => ({ ...p, rot: -p.yaw }); inst(glb.lamp.scene, L.lamps.map(p => ({ ...p, rot: -p.yaw + (p.side > 0 ? Math.PI : 0) }))); inst(glb.hydrant.scene, L.hydrants.map(R)); inst(glb.covered.scene, L.cars.map(p => ({ ...p, rot: p.yaw }))); inst(glb.barrier.scene, L.barriers.map(p => ({ ...p, rot: -p.yaw + Math.PI / 2 }))); inst(glb.planter.scene, L.planters.map(p => ({ ...p, sc: 1.4 })))
  const loose = {}; for (const [k, src] of [['bin', one(glb.trash)], ['bag', glb.bag.scene], ['box', glb.box.scene], ['chair', glb.chair.scene]]) { const l = L.props.filter(p => p.kind === k); if (k === 'bin') { const lid = src.children.find(o => o.name.includes('lid')); if (lid) { lid.position.x += .37; lid.position.y += .55; lid.updateMatrix() } } loose[k] = inst(src, l, { dyn: true }); loose[k].forEach(m => { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false }) }

  // mailboxes, utility poles and sagging wires
  const mb = mergeGeometries([new THREE.BoxGeometry(.09, 1.05, .09).translate(0, .52, 0), new THREE.CapsuleGeometry(.11, .26, 4, 12).rotateX(Math.PI / 2).translate(0, 1.13, 0).toNonIndexed && new THREE.CapsuleGeometry(.11, .26, 4, 12).rotateX(Math.PI / 2).translate(0, 1.13, 0)]), im = new THREE.InstancedMesh(mb, S(0x39424a, .45, .4), L.posts.length); L.posts.forEach((p, i) => im.setMatrixAt(i, new M4().compose(new V3(p.x, p.y, p.z), new Q().setFromAxisAngle(UP, -p.yaw + Math.PI / 2), new V3(1, 1, 1)))); im.castShadow = true; root.add(im)
  const wood = std('wood', 1, { color: 0xb8a894 }), pole = mergeGeometries([new THREE.CylinderGeometry(.11, .16, 9.4, 10).translate(0, 4.4, 0), new THREE.BoxGeometry(2.3, .12, .1).translate(0, 8.5, .1), new THREE.BoxGeometry(1.7, .1, .1).translate(0, 7.7, .1)]), pm = new THREE.InstancedMesh(pole, wood, L.poles.length); L.poles.forEach((p, i) => pm.setMatrixAt(i, new M4().compose(new V3(p.x, p.y, p.z), new Q().setFromAxisAngle(UP, -p.yaw), new V3(1, 1, 1)))); pm.castShadow = true; root.add(pm)
  const pts = []; for (let i = 0; i < L.poles.length - 1; i++) for (const [ox, oy] of [[-1.05, 8.62], [-.35, 8.62], [.4, 8.62], [1.05, 8.62], [-.7, 7.8], [.7, 7.8]]) { const a = L.poles[i], b = L.poles[i + 1], f = p => new V3(p.x + ox * Math.cos(p.yaw), p.y + oy, p.z + ox * Math.sin(p.yaw)), A = f(a), B = f(b); let pr = A; for (let k = 1; k <= 9; k++) { const t = k / 9, c = A.clone().lerp(B, t); c.y -= 4 * t * (1 - t) * .75; pts.push(pr, c); pr = c } } root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x1a1a1c })))

  // --- grass blades beside the road
  const bl = (() => { const p = [], n = [], c = [], N = 6; for (let i = 0; i < N; i++) { const a = i / N * 6.28 + i, r = .05 + .05 * (i % 3), x = Math.cos(a) * r, z = Math.sin(a) * r, w = .011, h = .13 + .07 * ((i * 7) % 4) / 3, dx = Math.cos(a + 1.5) * w, dz = Math.sin(a + 1.5) * w, lx = Math.cos(a) * .06, lz = Math.sin(a) * .06; p.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + lx, h, z + lz); for (let j = 0; j < 3; j++) n.push(lx, 1, lz); c.push(.11, .15, .045, .11, .15, .045, .25, .32, .11) } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g })()
  const blM = S(0xffffff, .9, 0, { vertexColors: true, side: 2 }); blM.onBeforeCompile = s => { s.uniforms.wt = wind; s.vertexShader = 'uniform float wt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 wp=instanceMatrix[3].xyz;transformed.xz+=vec2(sin(wt*2.+wp.x*.8+wp.z*.5),cos(wt*1.7+wp.z*.7))*position.y*.16;') }
  const per = q.high ? 1500 : 620; for (let s0 = -10; s0 < LENGTH; s0 += 30) { const g = new THREE.InstancedMesh(bl, blM, per), m = new M4(); for (let i = 0; i < per; i++) { const k = rnd() > .5 ? 1 : -1, d = k * (WALK + .1 + Math.pow(rnd(), 1.7) * 9), s = s0 + rnd() * 30; if (L.drives.some(v => v.side === k && Math.abs(v.s - s) < 1.75)) { m.makeScale(0, 0, 0) } else { const p = place(d, s); m.compose(new V3(p.x, p.y - .01, p.z), new Q().setFromAxisAngle(UP, rnd() * 6), new V3().setScalar(.7 + rnd() * .9)) } g.setMatrixAt(i, m) } g.computeBoundingSphere(); g.receiveShadow = true; g.userData.grass = -s0 - 15; root.add(g) }
  const grass = root.children.filter(o => o.userData.grass !== undefined)
  return { loose, hall: hp, tick(t, z) { wind.value = t; for (const g of grass) g.visible = Math.abs(g.userData.grass - z) < (q.high ? 85 : 50) } }
}
