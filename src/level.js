// The route: a pure function of (x, s). s = metres travelled = -z. No rendering here, so it also runs in Node tests.
export const LENGTH = 700, ROAD = 4.1, WALK = 6.4
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n) }
export const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g)
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
}
export const centre = s => (26 * Math.sin(s / 95) + 13 * Math.sin(s / 43 + 1)) * smooth(15, 130, s) * (1 - smooth(610, 700, s) * .55)
export const heading = s => Math.atan2(centre(s + .5) - centre(s - .5), 1) // lateral angle against -z

// Everything on the route that can upset a grandmother
export const BUMPS = [ // full-width speed bumps
  { s: 74, h: .11, w: .6 }, { s: 138, h: .13, w: .6 }, { s: 143, h: .13, w: .6 }, { s: 262, h: .17, w: .75 },
  { s: 395, h: .13, w: .6 }, { s: 400, h: .13, w: .6 }, { s: 405, h: .13, w: .6 }, { s: 560, h: .16, w: .7 }, { s: 640, h: .13, w: .6 }
]
export const HOLES = [[104, 1.7], [109, -1.4], [186, 2.2], [192, .2], [199, -2], [206, 1.6], [300, -1.8], [306, 1.5], [330, 0], [455, 1.9], [461, -1.7], [468, .6], [515, -1.2], [588, 1.5], [594, -1.8]].map(([s, d]) => ({ s, d, r: .72, h: .14 }))
export const BRIDGE = { s: 352, w: 11, h: 1.7 }
export const COBBLES = [476, 548]
export const ZONES = [
  { s: 58, text: 'Speed bumps ahead' }, { s: 92, text: 'The council "fixed" this road' }, { s: 178, text: 'Potholes. So many potholes.' },
  { s: 248, text: 'Downhill. Mind the brakes.' }, { s: 322, text: 'Hump bridge. Do NOT jump it.' }, { s: 470, text: 'Cobblestones' }, { s: 600, text: 'Bingo hall ahead!' }
]
export const base = s => 33 * (1 - smooth(20, 690, s)) + 1.5 * Math.sin(s / 36) * smooth(20, 90, s) * (1 - smooth(600, 680, s))
export function roadHeight(d, s) {
  let y = base(s) - d * d * .0024 // camber
  for (const b of BUMPS) { const t = Math.abs(s - b.s) / b.w; if (t < 1) y += b.h * .5 * (1 + Math.cos(Math.PI * t)) }
  for (const p of HOLES) { const a = Math.hypot(d - p.d, s - p.s) / p.r; if (a < 1) y -= p.h * smooth(1, .55, a) }
  const t = Math.abs(s - BRIDGE.s) / BRIDGE.w; if (t < 1) y += BRIDGE.h * .5 * (1 + Math.cos(Math.PI * t))
  if (s > COBBLES[0] && s < COBBLES[1]) y += (noise(d * 3.1, s * 3.1) - .5) * .035
  return y
}
export const lateral = (x, s) => (x - centre(s)) * Math.cos(heading(s))
export function height(x, s) {
  const d = lateral(x, s), a = Math.abs(d)
  if (a <= ROAD) return roadHeight(d, s)
  const edge = roadHeight(Math.sign(d) * ROAD, s) + .12 * smooth(ROAD, ROAD + .12, a)
  if (a < WALK) return edge
  const out = a - WALK, hill = noise(x * .021 + 7, s * .021) * 13 - 4.2 + noise(x * .07, s * .07 + 3) * 2
  return edge + hill * smooth(14, 60, out) - .1 * smooth(0, 2, out) + (noise(x * .35, s * .35) - .5) * .12 * smooth(0, 3, out)
}
export const place = (d, s) => { const h = heading(s), x = centre(s) + d * Math.cos(h), q = s - d * Math.sin(h); return { x, y: height(x, q), z: -q, yaw: h } }
