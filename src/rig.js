// Grandma's body: rest joints measured from the model (glTF space, metres, facing +Z), and how she sits.
const P = (x, y, z) => [x, y, z]
const J = { pelvis: P(0, .756, .03), spine_02: P(0, .886, .004), neck_01: P(0, 1.237, .043), top: P(0, 1.5, .07),
  upperarm: P(.148, 1.154, .059), lowerarm: P(.297, 1.008, .074), hand: P(.402, .907, .207), thigh: P(.097, .741, .02), calf: P(.122, .429, .046), foot: P(.183, .076, .02) }
const m = (p, k) => [p[0] * k, p[1], p[2]]
export const PARTS = [
  // name, bone, parent, joint, end, radius, mass, seated direction (null = keep upright)
  { n: 'pelvis', bone: 'pelvis', p: null, a: J.pelvis, b: J.spine_02, r: .14, m: 16, dir: [0, 1, -.12] },
  { n: 'chest', bone: 'spine_02', p: 'pelvis', a: J.spine_02, b: J.neck_01, r: .135, m: 19, dir: [0, 1, -.1], w: 26 },
  { n: 'head', bone: 'neck_01', p: 'chest', a: J.neck_01, b: J.top, r: .095, m: 5, dir: [0, 1, .06], w: 20 }
]
for (const [k, sd] of [[1, 'l'], [-1, 'r']]) PARTS.push(
  { n: 'uarm_' + sd, bone: 'upperarm_' + sd, p: 'chest', a: m(J.upperarm, k), b: m(J.lowerarm, k), r: .045, m: 2.2, dir: [.32 * k, -1, .22], w: 17 },
  { n: 'farm_' + sd, bone: 'lowerarm_' + sd, p: 'uarm_' + sd, a: m(J.lowerarm, k), b: m(J.hand, k), r: .038, m: 1.6, dir: k > 0 ? [-.35, -.25, 1] : [.3, .42, 1], w: 17 },
  { n: 'thigh_' + sd, bone: 'thigh_' + sd, p: 'pelvis', a: m(J.thigh, k), b: m(J.calf, k), r: .072, m: 6, dir: [.13 * k, .02, 1], w: 20 },
  { n: 'shin_' + sd, bone: 'calf_' + sd, p: 'thigh_' + sd, a: m(J.calf, k), b: m(J.foot, k), r: .052, m: 3.4, dir: [.02 * k, -1, .12], w: 15 })
export const SEAT_PELVIS = .16 // pelvis joint above the cushion
