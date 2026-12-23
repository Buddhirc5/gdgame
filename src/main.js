import '@fontsource-variable/bricolage-grotesque'
import '@fontsource/young-serif'
import './style.css'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect, HueSaturationEffect, BrightnessContrastEffect } from 'postprocessing'
import { N8AOPostPass } from 'n8ao'
import { ready, Sim, DT, len } from './sim.js'
import { layout, buildWorld, SUN } from './world.js'
import { buildActors, snapshot, blend, FRAME } from './actors.js'
import { Sound } from './audio.js'
import { LENGTH, ZONES, BRIDGE, COBBLES, centre, height, lateral, WALK } from './level.js'

const $ = id => document.getElementById(id), V3 = THREE.Vector3, params = new URLSearchParams(location.search)
const touch = matchMedia('(pointer: coarse)').matches, q = { high: params.has('low') ? false : !touch }
const LIMIT = 80
const LINES = { bumps: 'Mind the bumps, dear.', tea: 'My tea! Slow down!', hip: 'Ooh! That was my good hip!', field: 'Did you learn to drive in a field?', husbands: 'I’ve buried three husbands, and none of them drove like this.', dawdle: 'Bingo starts soon. Don’t dawdle.', lovely: 'Lovely day for it.', pothole: 'That was a pothole. You’re supposed to miss them.', takeoff: 'I said hurry up, not take off!', house: 'I can see my house from up here.', scream: 'AAAAAAAAH!', fine: 'I’m fine! I’m fine. The sofa isn’t.', daughter: 'Call my daughter. The nice one.', twostars: 'Two stars. One of them is for the view.', bingo: 'Bingo! Same time next week, dear.', perfect: 'Not a drop spilled. Marry someone who drives like you.' }

// --- loading
const base = 'assets/', gltf = new GLTFLoader(), tl = new THREE.TextureLoader(), cache = {}
let done = 0, total = 0
const steps = ['Finding her glasses', 'Boiling the kettle', 'Lifting the sofa. Mind your back', 'Hiding the potholes', 'Nearly there, dear']
const track = p => { total++; return p.then(v => { done++; $('loadbar').style.width = done / total * 100 + '%'; $('loadmsg').textContent = steps[Math.min(4, done / total * 5 | 0)]; return v }) }
const tex = (k, rep = 1, srgb = false) => { const t = cache[k].clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = q.high ? 12 : 4; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t }
const retry = async (f, n = 2) => { try { return await f() } catch (e) { if (!n) throw e; await new Promise(r => setTimeout(r, 800)); return retry(f, n - 1) } }

let renderer, scene, camera, composer, world, actors, sim, L, env, ao
const sound = new Sound()
let mode = 'title', prev, cur, pose = new Float32Array(FRAME), acc = 0, last = 0, clock = 0, slow = 1, shake = 0, hits = new Set(), modeT = 0, subT = 0, mouthT = 0, talk = 0, gap = 0, zone = -1, best = 0, blinkT = 2, drops, camP = new V3(), camT = new V3(), hist = [], replay = null, sofa0 = 0, adapt = { t: 0, n: 0, pr: 1 }
const input = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 }; let steerSm = 0, lookW = 1

function fail(e) { console.error(e); $('load').hidden = false; $('fade').style.opacity = 1; const gl = document.createElement('canvas').getContext('webgl2'); $('loadmsg').textContent = gl ? 'The game couldn’t load. Check your connection and refresh the page.' : 'This browser can’t show 3D graphics (WebGL 2). Try an up-to-date browser.' }

async function boot() {
  renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(48, 1, .15, 900)
  const texs = ['asphalt', 'concrete', 'grass', 'cobble', 'roof', 'brick', 'wood', 'plaster'].flatMap(k => ['c', 'n', 'r'].map(s => k + '_' + s)), models = { gran: 'grandma', truck: 'truck', sofa: 'sofa', tea: 'tea', houses: 'houses', tree_a: 'tree_a', tree_b: 'tree_b', shrub: 'shrub', lamp: 'lamp', hydrant: 'hydrant', trash: 'trash', bag: 'bag', box: 'box', barrier: 'barrier', covered: 'covered', planter: 'planter', chair: 'chair' }, glb = {}
  let sky, hdr
  await Promise.all([track(ready()), track(document.fonts.ready), ...texs.map(k => track(retry(() => tl.loadAsync(base + 'tex/' + k + '.webp')).then(t => cache[k] = t))), ...Object.entries(models).map(([k, f]) => track(retry(() => gltf.loadAsync(base + f + '.glb')).then(g => glb[k] = g))), track(retry(() => tl.loadAsync(base + 'sky.webp')).then(t => sky = t)), track(retry(() => new HDRLoader().loadAsync(base + 'sky.hdr')).then(t => hdr = t))])
  // sky photo for the eye, HDR version of the same sky for the light. Rotated so its sun matches ours.
  const turn = Math.atan2(SUN.z, SUN.x) - Math.PI * .2; sky.mapping = hdr.mapping = THREE.EquirectangularReflectionMapping; sky.colorSpace = THREE.SRGBColorSpace; scene.background = sky; scene.backgroundIntensity = 1.9
  const pm = new THREE.PMREMGenerator(renderer); env = pm.fromEquirectangular(hdr).texture; scene.environment = env; scene.environmentIntensity = q.high ? .95 : .8; scene.backgroundRotation.y = scene.environmentRotation.y = turn; hdr.dispose()
  scene.fog = new THREE.FogExp2(0xb4c8d8, .0021)
  const sun = new THREE.DirectionalLight(0xffd3a0, 7.2); sun.castShadow = true; sun.shadow.mapSize.setScalar(q.high ? 4096 : 1536); Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 44, bottom: -30, near: 1, far: 190 }); sun.shadow.bias = -.00025; sun.shadow.normalBias = .035; sun.shadow.radius = 2.2; scene.add(sun, sun.target); scene.userData.sun = sun
  L = layout(); const assets = { tex, glb }; world = buildWorld(scene, assets, L, q); actors = buildActors(scene, assets)
  drops = { m: new THREE.InstancedMesh(new THREE.SphereGeometry(.013, 6, 5), new THREE.MeshStandardMaterial({ color: 0x7a3a12, roughness: .1 }), 60), p: Array.from({ length: 60 }, () => ({ l: 0, p: new V3(), v: new V3() })), i: 0 }; drops.m.frustumCulled = false; scene.add(drops.m)
  composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 }); composer.addPass(new RenderPass(scene, camera))
  if (q.high) { ao = new N8AOPostPass(scene, camera, 1, 1); Object.assign(ao.configuration, { aoRadius: 1.4, distanceFalloff: .6, intensity: 2, halfRes: true, depthAwareUpsampling: true, gammaCorrection: false }); ao.setQualityMode('Medium'); composer.addPass(ao) }
  const fx = [new SMAAEffect(), new BloomEffect({ intensity: .5, luminanceThreshold: 1.05, luminanceSmoothing: .25, mipmapBlur: true, radius: .62 }), new ToneMappingEffect({ mode: ToneMappingMode.AGX }), new HueSaturationEffect({ saturation: .24 }), new BrightnessContrastEffect({ contrast: .16, brightness: .0 }), new VignetteEffect({ offset: .28, darkness: .36 })]
  composer.addPass(new EffectPass(camera, ...fx)); resize(); reset(); renderer.compile(scene, camera)
  $('load').hidden = true; $('title').hidden = false; $('fade').style.opacity = 0; requestAnimationFrame(t => { last = t; frame(t) })
  window.__game = { ao, cost() { const i = renderer.info; i.autoReset = false; i.reset(); composer.render(.016); const r = { calls: i.render.calls, tris: i.render.triangles }; i.autoReset = true; return r }, get sim() { return sim }, get mode() { return mode }, input, renderer, camera, actors, start, hits, warp, state: () => ({ mode, replay: !!replay, s: Math.round(sim.travel), v: Math.round(sim.speed * 3.6), tea: +sim.tea.toFixed(2), clock: Math.round(clock), hits: [...hits] }), ff(sec, drive, until) { const n = sec * 60; for (let i = 0; i < n; i++) { drive?.(sim, input); update(1 / 60, performance.now() + i * 16.7); if (until?.(mode, replay)) break } last = performance.now() } }
}
function resize() { const w = innerWidth, h = innerHeight; adapt.max = Math.min(devicePixelRatio, q.high ? 1.75 : 1.5); renderer.setPixelRatio(adapt.max * adapt.pr); composer.setSize(w, h); camera.aspect = w / h; camera.fov = w < h ? 66 : 48; camera.updateProjectionMatrix() }
addEventListener('resize', () => composer && resize())

function reset() { sim?.world.free(); sim = new Sim(L.props); prev = snapshot(sim, new Float32Array(FRAME)); cur = prev.slice(); acc = 0; clock = 0; slow = 1; hist = []; replay = null; hits.clear(); zone = -1; sofa0 = sim.toCar(sim.couch.translation()).x; steerSm = 0; gap = 3; sync(true); actors.pose(cur) }
function start() {
  if (mode === 'title') sound.start(Object.fromEntries(Object.keys(LINES).map(k => [k, `${base}voice/${k}.mp3`]))).then(() => mode === 'drive' && clock < 3 && say('bumps'))
  else { $('fade').style.transition = 'none'; $('fade').style.opacity = 1; reset(); requestAnimationFrame(() => { $('fade').style.transition = ''; $('fade').style.opacity = 0 }); setTimeout(() => say(Math.random() < .5 ? 'lovely' : 'dawdle'), 900) }
  mode = 'drive'; modeT = 0; $('title').hidden = true; $('end').hidden = true; $('hud').hidden = false; hint('Hold Go. Keep it smooth.', 'Hold ↑ to go. Keep it smooth.')
}
function warp(s) { const p = sim.car.translation(), d = new V3(centre(s) - p.x, height(centre(s), s) - height(p.x, -p.z), -s - p.z); for (const b of [sim.car, sim.couch, ...Object.values(sim.parts).map(x => x.body)]) { const t = b.translation(); b.setTranslation({ x: t.x + d.x, y: t.y + d.y + .05, z: t.z + d.z }, true) } prev = snapshot(sim, prev); cur = snapshot(sim, cur); camP.add(d); camT.add(d) }

let hintT; function hint(t, k) { $('hint').textContent = !touch && k ? k : t; $('hint').classList.add('on'); clearTimeout(hintT); hintT = setTimeout(() => $('hint').classList.remove('on'), 2600) }
function say(k, force) { if (gap > 0 && !force) return; const d = sound.say(k) || 1 + LINES[k].length * .055; $('sub').textContent = LINES[k]; $('sub').classList.add('on'); subT = d + .5; mouthT = d; gap = d + 3.5 + Math.random() * 3 }

// --- controls
const keys = { ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'hand' }
addEventListener('keydown', e => { const k = keys[e.code]; if (k && mode === 'drive') { input[k] = 1; e.preventDefault() } if (e.code === 'KeyR' && mode !== 'title' && !e.repeat) start(); if (e.code === 'KeyM' && !e.repeat) toggleMute() })
addEventListener('keyup', e => { const k = keys[e.code]; if (k) input[k] = 0 }); addEventListener('blur', () => { for (const k in input) input[k] = 0 })
for (const b of document.querySelectorAll('#pad button')) { const k = b.dataset.k, up = () => { input[k] = 0; b.classList.remove('on') }; b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId) } catch {} input[k] = 1; b.classList.add('on') }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, up); b.addEventListener('contextmenu', e => e.preventDefault()) }
$('play').onclick = $('again').onclick = start
const icon = m => $('mute').innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/>${m ? '<path d="M17 9l5 6M22 9l-5 6"/>' : '<path d="M16.5 8.5a5 5 0 010 7M19 6a9 9 0 010 12"/>'}</svg>`, toggleMute = () => { sound.mute(!sound.muted); icon(sound.muted) }; $('mute').onclick = toggleMute; icon(false)
document.addEventListener('visibilitychange', () => { if (sound.ctx) document.hidden ? sound.ctx.suspend() : sound.ctx.resume() })
const pad = () => { const g = [...(navigator.getGamepads?.() || [])].find(Boolean); if (!g) return null; const b = i => g.buttons[i]?.value || 0; return { gas: Math.max(b(7), b(0)), brake: Math.max(b(6), b(2)), steer: Math.abs(g.axes[0]) > .12 ? g.axes[0] : 0, go: b(9) } }

function events() {
  for (const e of sim.events.splice(0)) {
    if (e.type === 'land') { sound.thump(1); shake = .5; hits.add('air'); if (Math.abs(sim.travel - BRIDGE.s) < 30) hits.add('bridge'); say('takeoff', e.air > .4) }
    if (e.type === 'offseat') { hits.add('offseat'); sound.say('scream'); $('sub').textContent = LINES.scream; $('sub').classList.add('on'); subT = 2; mouthT = 0; gap = 2; if (mode === 'drive') slow = .3, setTimeout(() => { if (mode === 'drive') slow = 1 }, 900) }
    if (e.type === 'fail') { mode = 'fall'; modeT = 0; slow = .22; sound.hush(); hits.add('landed'); for (const k in input) input[k] = 0; navigator.vibrate?.([60, 40, 120]) }
    if (e.type === 'win') { mode = 'win'; modeT = 0; hits.add('made'); hits.add(clock <= LIMIT ? 'ontime' : 'late'); sound.hush() }
  }
}
let thumpCool = 0
function step(dt) {
  const g = pad(); steerSm += ((g?.steer ? -g.steer : input.left - input.right) - steerSm) * Math.min(1, dt * 9); const cmd = { gas: Math.max(input.gas, g?.gas || 0), brake: Math.max(input.brake, g?.brake || 0), steer: steerSm, hand: input.hand }
  if (mode === 'title') { Object.assign(cmd, { gas: 0, brake: 0, steer: 0 }) }
  acc += dt * slow; let n = 0; while (acc >= DT && n++ < 14) { [prev, cur] = [cur, prev]; sim.step(cmd); snapshot(sim, cur); acc -= DT; if (mode !== 'title') { if ((hist.c = (hist.c || 0) + 1) % 2 === 0) { hist.push(cur.slice()); if (hist.length > 270) hist.shift() } } if (mode === 'drive') events() } if (n >= 14) acc = 0
  blend(prev, cur, Math.min(1, acc / DT), pose); thumpCool -= dt
  if (mode !== 'drive') return cmd
  const v = Math.abs(sim.speed) * 3.6, p = sim.car.translation(), d = Math.abs(lateral(p.x, -p.z))
  if (sim.state === 'drive') clock += dt * slow
  if (sim.jolt > 9 && thumpCool < 0) { thumpCool = .28; const k = Math.min(1, sim.jolt / 26); sound.thump(k); shake = Math.max(shake, k * .35); spill(Math.round(k * 9)); if (sim.jolt > 13) { hits.add('jolt'); say(['tea', 'hip', 'pothole', 'field'][Math.random() * 4 | 0]) } }
  if (v > 60) hits.add('fast'); if (d > WALK) hits.add('lawn'); if (sim.speed < -1) hits.add('reverse'); if (sim.tea < .5) hits.add('halftea'); if (Math.abs(sim.toCar(sim.couch.translation()).x - sofa0) > .3) hits.add('sofa'); for (const l of sim.loose) if (l.p.kind && len(l.b.linvel()) > 1.2) hits.add(l.p.kind === 'bin' ? 'bin' : 'litter')
  gap -= dt; if (gap < 0) { gap = 0; if (Math.random() < dt * .16) say(v > 45 ? 'husbands' : clock > 50 ? 'dawdle' : ['lovely', 'house', 'field'][Math.random() * 3 | 0]) }
  while (zone + 1 < ZONES.length && sim.travel > ZONES[zone + 1].s) hint(ZONES[++zone].text)
  sound.drive(sim.speed, cmd.gas, Math.min(1, Math.max(0, Math.abs(cmd.steer) * v / 60 - .35) + (input.hand && v > 12 ? .8 : 0)), sim.travel > COBBLES[0] && sim.travel < COBBLES[1] || d > WALK, slow)
  return cmd
}
function spill(n) { const w = new V3(); actors.cup.getWorldPosition(w); const c = sim.car.linvel(); for (let i = 0; i < n && sim.tea > .02; i++) { const d = drops.p[drops.i++ % 60]; d.l = .8; d.p.copy(w).y += .07; d.v.set(c.x + (Math.random() - .5) * 1.4, c.y + 1.2 + Math.random() * 1.6, c.z + (Math.random() - .5) * 1.4) } }
const dm = new THREE.Matrix4()
function sync(snap) { const p = sim.car.translation(), s = scene.userData.sun; const cx = p.x, cz = p.z - 13, t = 68 / s.shadow.mapSize.x; s.target.position.set(Math.round(cx / t / 8) * t * 8, p.y, Math.round(cz / t / 8) * t * 8); s.position.copy(s.target.position).addScaledVector(SUN, 95); s.target.updateMatrixWorld() }

// --- cameras
const cp = new V3(), ct = new V3(), fw = new V3(), up = new V3(0, 1, 0)
function look(dt, now) {
  const car = actors.car, c = car.position; fw.set(1, 0, 0).applyQuaternion(car.quaternion); fw.y = 0; fw.normalize(); let k = 5, fov = innerWidth < innerHeight ? 66 : 48
  if (mode === 'title') { const a = -.62 + Math.sin(now * .00012) * .16; const back = fw.clone().multiplyScalar(-1).applyAxisAngle(up, a), r = innerWidth < innerHeight ? 6.4 : 4.7; cp.copy(c).addScaledVector(back, r).add(new V3(0, 2.75, 0)); const side = new V3().crossVectors(back, up).normalize(); ct.copy(c).add(new V3(0, 2.02, 0)).addScaledVector(side, innerWidth < innerHeight ? 0 : 1.05); if (innerWidth < innerHeight) ct.y -= .9; fov = innerWidth < innerHeight ? 60 : 40; k = 99 }
  else if (mode === 'drive') { const v = Math.max(0, sim.speed); cp.copy(c).addScaledVector(fw, -(6.0 + v * .06)).add(new V3(0, 3.75, 0)); ct.copy(c).addScaledVector(fw, 2.6).add(new V3(0, 1.5, 0)); fov += v * .32; k = 6 }
  else if (replay) { const g = actors.bones.head.getWorldPosition(new V3()), s = replay.shot; if (s === 0) { cp.copy(replay.mid).add(replay.side.clone().multiplyScalar(5.4)); cp.y = Math.max(height(cp.x, -cp.z) + .55, replay.mid.y - 1.2) } else cp.copy(g).addScaledVector(fw, -2.1).add(new V3(.7, .35, 0)); ct.copy(g); ct.y -= s ? .1 : .35; fov = s ? 42 : 38; k = s ? 9 : 99 }
  else if (mode === 'fall') { const g = actors.bones.spine_02.getWorldPosition(new V3()); cp.copy(g).addScaledVector(fw, -3.3).add(new V3(1.6, 1.1, 1)); cp.y = Math.max(cp.y, height(cp.x, -cp.z) + .8); ct.copy(g); fov = 46; k = 3.2 }
  else if (mode === 'end' && !hits.has('made')) { const g = actors.bones.spine_02.getWorldPosition(new V3()), a = .6 + modeT * .05, w = innerWidth > 700; cp.copy(g).add(new V3(Math.sin(a) * 3.1, 1.35, Math.cos(a) * 3.1)); const r = new V3(Math.cos(a), 0, -Math.sin(a)); ct.copy(g).addScaledVector(r, w ? .95 : 0); if (!w) ct.y -= .75; fov = 46; k = 2.6 }
  else { const a = 2.5 + modeT * .07, g = c; cp.copy(g).add(new V3(Math.sin(a) * 5.2, 3.0, Math.cos(a) * 5.2 + 1)); if (modeT < 99) { cp.copy(c).addScaledVector(fw, -5.0).add(new V3(2.4, 2.75, 0)) } ct.copy(c).addScaledVector(fw, .6).add(new V3(innerWidth > 700 ? 1.6 : 0, 2.25, 0)); fov = 44; k = 2 }
  const a = 1 - Math.exp(-k * dt); if (k > 50) { camP.copy(cp); camT.copy(ct) } else { camP.lerp(cp, a); camT.lerp(ct, Math.min(1, a * 1.5)) }
  const gy = height(camP.x, -camP.z) + .45; if (camP.y < gy) camP.y = gy
  camera.position.copy(camP); shake *= Math.exp(-dt * 6); if (shake > .01) camera.position.add(new V3(Math.sin(now * .061), Math.sin(now * .083), 0).multiplyScalar(shake * .12)); camera.lookAt(camT); camera.fov += (fov - camera.fov) * (k > 50 ? 1 : a); camera.updateProjectionMatrix()
}

// --- the end: a bingo card of everything that went wrong
const SQ = [['bin', 'Met a bin'], ['fast', 'Over 60 km/h'], ['halftea', 'Lost half the tea'], ['air', 'All four wheels up'], ['sofa', 'Sofa went for a walk'], ['jolt', 'Hip replaced'], ['made', 'Made it to bingo'], ['lawn', 'Drove on a lawn'], ['landed', 'Grandma landed'], ['ontime', 'On time'], ['offseat', 'She stood up'], ['litter', 'Littering'], ['bridge', 'Jumped the bridge'], ['full', 'Tea intact'], ['late', 'Missed the first game'], ['reverse', 'Went backwards']]
function finish() {
  mode = 'end'; const won = hits.has('made'), tea = sim.tea; if (won && tea > .85) hits.add('full')
  let stars = won ? 2 + (clock <= LIMIT ? 1 : 0) + (tea > .5 ? 1 : 0) + (tea > .85 && !hits.has('offseat') ? 1 : 0) : sim.travel > 350 ? 2 : 1; const m = Math.max(0, Math.round(sim.travel)), left = Math.max(0, Math.round(LENGTH - 12 - m))
  $('verdict').textContent = won ? (stars === 5 ? 'Delivered, not a hair out of place' : 'She made it to bingo') : left < 60 ? `You dropped her ${left} m from bingo` : `You dropped Grandma after ${m} m`
  $('stars').innerHTML = Array.from({ length: 5 }, (_, i) => `<svg viewBox="0 0 24 24" class="${i < stars ? 'on' : ''}"><path d="M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5L2.6 9.500l6.5-.9z"/></svg>`).join(''); $('stars').setAttribute('aria-label', stars + ' out of 5 stars')
  const line = won ? (stars === 5 ? 'perfect' : 'bingo') : ['fine', 'daughter', 'twostars'].filter(k => k !== 'twostars' || stars === 2)[Math.random() * (stars === 2 ? 3 : 2) | 0]; $('quote').textContent = '“' + LINES[line] + '”'; gap = 0; setTimeout(() => { if (mode === 'end') { say(line, true); $('sub').classList.remove('on') } }, 350)
  const h = SQ.map(s => hits.has(s[0])), lines = [0, 1, 2, 3].flatMap(i => [[0, 1, 2, 3].map(j => i * 4 + j), [0, 1, 2, 3].map(j => j * 4 + i)]).concat([[0, 5, 10, 15], [3, 6, 9, 12]]).filter(l => l.every(i => h[i])), inl = new Set(lines.flat()); let o = 0
  $('bingo').innerHTML = SQ.map((s, i) => `<div class="${h[i] ? 'hit' : ''} ${inl.has(i) ? 'line' : ''}" style="--d:${h[i] ? .35 + o++ * .13 : 0}s">${s[1]}</div>`).join('')
  let rec = 0; try { rec = +localStorage.getItem('ddg-best') || 0; localStorage.setItem('ddg-best', Math.max(rec, m)) } catch {}
  window.__share = `${won ? 'I got Grandma to bingo' : `I dropped Grandma after ${m} m`}. ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}\n${[0, 1, 2, 3].map(r => h.slice(r * 4, r * 4 + 4).map(x => x ? '🔵' : '⚪').join('')).join('\n')}\n`
  $('hud').hidden = true; $('end').hidden = false; $('again').focus({ preventScroll: true })
}
$('share').onclick = async () => { const text = window.__share, url = location.origin + location.pathname; try { if (navigator.share) await navigator.share({ title: 'Don’t Drop Grandma', text, url }); else { await navigator.clipboard.writeText(text + url); $('share').textContent = 'Copied'; setTimeout(() => $('share').textContent = 'Share', 1500) } } catch {} }

const t0 = { hud: 0 }
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, Math.max(.001, (now - last) / 1000)); last = now; update(dt, now); composer.render(dt); pace(dt)
}
function update(dt, now) {
  modeT += dt
  if (replay) { replay.i += dt * 60 * replay.rate; const n = replay.f.length - 1, i = Math.min(n, replay.i | 0); blend(replay.f[i], replay.f[Math.min(n, i + 1)], Math.min(1, replay.i - i), pose); if (replay.i >= n) { replay = null; slow = 1; finish() } }
  else if (mode !== 'end') step(dt); else { sim.step({}); snapshot(sim, pose) }
  if (mode === 'fall' && !replay) { slow = modeT < 1.7 ? .22 : .9; if (modeT > 3.4 && hist.length > 200) { const f = hist.slice(-Math.min(hist.length, 215), -40), c = f[0].slice(0, 3), e = f[f.length - 1].slice(26, 29), mid = new V3((c[0] + e[0] * 2) / 3, (c[1] + e[1] * 2) / 3 + 1, (c[2] + e[2] * 2) / 3), dir = new V3(e[0] - c[0], 0, e[2] - c[2]).normalize(), fall = new V3(e[0] - c[0], 0, 0); replay = { f, i: 0, rate: .55, shot: 0, mid, side: new V3(-dir.z, 0, dir.x) }; if (replay.side.dot(SUN) < 0) replay.side.negate(); hint('Instant replay') } else if (modeT > 3.4) finish() }
  if (mode === 'win' && modeT > 2.2) finish()
  actors.pose(pose); lookW += ((sim.seated || mode === 'end' ? 1 : 0) - lookW) * Math.min(1, dt * 5); actors.watch(camera.position, replay ? 0 : lookW); actors.holdCup(sim.tea); sync()
  // her face
  subT -= dt; if (subT < 0) $('sub').classList.remove('on'); mouthT -= dt; blinkT -= dt; if (blinkT < -.1) blinkT = 1.5 + Math.random() * 3.5; const scared = !sim.seated && mode !== 'end' && mode !== 'win' ? 1 : Math.min(1, Math.max(0, (sim.peak - 9) / 12))
  actors.face(dt, { scream: scared, talk: mouthT > 0 && scared < .5 ? .35 + .65 * Math.abs(Math.sin(now * .017) * Math.sin(now * .0071)) : 0, blink: blinkT < 0 && scared < .4 ? 1 : 0, smile: mode === 'win' || (mode === 'title' && Math.sin(now * .0004) > .3) || (mode === 'end' && hits.has('made')) ? .9 : 0, grumpy: mode === 'drive' ? Math.min(.8, .15 + (1 - sim.tea)) : mode === 'end' && !hits.has('made') ? .9 : .1 })
  for (let i = 0; i < 60; i++) { const d = drops.p[i]; if (d.l > 0) { d.l -= dt * slow; d.v.y -= 9.8 * dt * slow; d.p.addScaledVector(d.v, dt * slow); dm.makeTranslation(d.p.x, d.p.y, d.p.z) } else dm.makeScale(0, 0, 0); drops.m.setMatrixAt(i, dm) } drops.m.instanceMatrix.needsUpdate = true
  const n = { bin: 0, bag: 0, box: 0, chair: 0 }, M = new THREE.Matrix4(), P = new V3(), Qq = new THREE.Quaternion(), one = new V3(1, 1, 1); if (!loose.init || (loose.f = (loose.f || 0) + 1) % 1 === 0) { for (const l of sim.loose) { if (!l.p.kind) continue; const i = n[l.p.kind]++; if (loose.init && l.b.isSleeping()) continue; const t = l.b.translation(), r = l.b.rotation(); M.compose(P.set(t.x, t.y, t.z), Qq.set(r.x, r.y, r.z, r.w), one); for (const im of world.loose[l.p.kind]) { im.setMatrixAt(i, dm.multiplyMatrices(M, im.userData.base)); im.instanceMatrix.needsUpdate = true } } loose.init = loose.sim === sim; loose.sim = sim }
  look(dt, now); world.tick(now / 1000, camera.position.z)
  if (mode === 'drive' && (t0.hud += dt) > .08) { t0.hud = 0; $('kmh').textContent = Math.abs(sim.speed * 3.6).toFixed(0); $('teapc').textContent = Math.round(sim.tea * 100) + '%'; $('tealevel').style.height = sim.tea * 88 + '%'; const r = Math.max(0, LIMIT - clock); $('time').textContent = r ? `${r / 60 | 0}:${String(Math.floor(r % 60)).padStart(2, '0')}` : 'Late'; $('clock').classList.toggle('late', r < 15); $('prog').style.width = Math.max(0, sim.travel / (LENGTH - 12) * 100) + '%' }
}
function pace(dt) {
  // keep it smooth: trade resolution for frame rate on slower phones
  adapt.t += dt; adapt.n++; if (adapt.t > 2.5 && !document.hidden) { const fps = adapt.n / adapt.t; adapt.t = adapt.n = 0; const w = fps < 40 ? Math.max(.55, adapt.pr - .12) : fps > 57 ? Math.min(1, adapt.pr + .06) : adapt.pr; if (Math.abs(w - adapt.pr) > .01 && !params.has('fixed')) { adapt.pr = w; resize() } }
}
const loose = {}
boot().catch(fail)
