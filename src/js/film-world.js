// The film's world: where every formation stands, its points and its hairlines, the camera and the timeline.
import * as THREE from 'three'

export const TAU = Math.PI * 2
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
export const bump = (a, b, c, d, x) => ss(a, b, x) * (1 - ss(c, d, x))
let seed = 7 // the same picture on every visit
export const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const G = () => (R() + R() + R() - 1.5) / 1.5

const CZ = -8 // centre of the lattice and the bell
export const FLOOR = -1
const DOOR = -26
const NET = new THREE.Vector3(0, 0, -34)
const TILT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.55)
export const ROSE_AXIS = new THREE.Vector3(0, 0, 1).applyQuaternion(TILT)
const LEAF_A = 1.36

const bell = (a, v) => {
  const r = 3 * Math.sin((v * Math.PI) / 2), y = FLOOR + 2.7 * Math.cos((v * Math.PI) / 2)
  return [Math.cos(a) * r, y, CZ + Math.sin(a) * r]
}
const LEAF = bell(LEAF_A, 1)

/* a rose as one surface: x runs from heart to rim, th winds outwards petal by petal */
function rose(x, th) {
  const phi = (Math.PI / 2) * Math.exp(-th / (8 * Math.PI))
  const m = (((3.6 * th) % TAU) + TAU) % TAU
  const X = 1 - 0.5 * (1.25 * (1 - m / Math.PI) ** 2 - 0.25) ** 2
  const y = 1.95653 * x * x * (1.27689 * x - 1) ** 2 * Math.sin(phi)
  const r = X * (x * Math.sin(phi) + y * Math.cos(phi))
  return new THREE.Vector3(r * Math.sin(th), r * Math.cos(th), X * (x * Math.cos(phi) - y * Math.sin(phi)) - 0.42).multiplyScalar(2.15).applyQuaternion(TILT)
}

/* three oblique basis vectors */
const B1 = [0.92, 0.1, 0.16], B2 = [-0.2, 0.9, 0.12], B3 = [0.14, -0.16, 0.95]
const site = (i, j, k) => [B1[0] * i + B2[0] * j + B3[0] * k, B1[1] * i + B2[1] * j + B3[1] * k, CZ + B1[2] * i + B2[2] * j + B3[2] * k]

const PEERS = Array.from({ length: 26 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 26, r = Math.sqrt(1 - y * y), a = i * 2.39996
  return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(3.4)
})
const PEER = PEERS[9].clone().add(NET).toArray()
const ball = (r) => { const a = R() * TAU, b = Math.acos(2 * R() - 1); return [r * Math.sin(b) * Math.cos(a), r * Math.cos(b), r * Math.sin(b) * Math.sin(a)] }

/* formations: (i, n) -> [x, y, z, brightness] */
export const FORMS = {
  rose(i, n) {
    const u = i / n
    if (u < 0.8) {
      const edge = R() < 0.34
      const v = rose(edge ? 0.985 + R() * 0.015 : Math.sqrt(R()), -TAU + R() * 17 * Math.PI)
      return [v.x + G() * 0.012, v.y + G() * 0.012, v.z + G() * 0.012, edge ? 0.55 + R() * 0.45 : 0.1 + R() * 0.3]
    }
    if (u < 0.9) { // the ring the rose sits in
      const a = R() * TAU, r = 2.15 + (R() < 0.5 ? 0.15 : 0) + G() * 0.02
      const v = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, -0.5 + G() * 0.03).applyQuaternion(TILT)
      return [v.x, v.y, v.z, 0.25 + R() * 0.6]
    }
    const p = ball(2.6 + R() ** 2 * 5)
    return [p[0], p[1] * 0.8, p[2], R() * 0.35]
  },
  lattice() {
    const hot = R() < 0.12, f = hot ? 0.012 : 0.1 * R()
    const s = site(Math.round((R() - 0.5) * 19), Math.round((R() - 0.5) * 13), Math.round((R() - 0.5) * 15))
    return [s[0] + G() * f, s[1] + G() * f, s[2] + G() * f, hot ? 0.7 + R() * 0.25 : 0.2 + R() * 0.45]
  },
  bell(i, n) {
    if (i / n < 0.82) {
      const b = bell((Math.floor(R() * 132) / 132) * TAU, clamp(R() < 0.4 ? 0.42 + G() * 0.14 : Math.sqrt(R()), 0.02, 1))
      return [b[0] + G() * 0.015, b[1], b[2] + G() * 0.015, 0.15 + R() * 0.55]
    }
    const a = R() * TAU, r = 3 + R() ** 2 * 5
    return [Math.cos(a) * r, FLOOR + 0.01, CZ + Math.sin(a) * r, R() * 0.45]
  },
  hall(i, n) {
    const u = i / n
    if (u < 0.1) return [(R() - 0.5) * 1.7, FLOOR + 0.1 + R() * 2.3, DOOR + G() * 0.05, 0.85 + R() * 0.15]
    if (u < 0.15) return [(R() - 0.5) * 1.9, FLOOR + 0.02, DOOR + R() * R() * 9, 0.5 + R() * 0.4]
    const side = R() < 0.5 ? -1 : 1, z = 1 - R() ** 0.8 * 27
    if (u < 0.8) return [side * (2.25 + R() * 0.9), FLOOR + 0.35 + Math.floor(R() * 6) * 0.72 + (R() < 0.6 ? 0 : R() * 0.5), z, R() < 0.12 ? 0.9 : 0.12 + R() * 0.4]
    return [(R() - 0.5) * 6, FLOOR + R() * 4.6, z, R() * 0.25]
  },
  net(i, n) {
    const u = i / n
    if (u < 0.5) { const c = PEERS[i % 26], p = ball(R() ** 0.6 * 0.16); return [NET.x + c.x + p[0], NET.y + c.y + p[1], NET.z + c.z + p[2], 0.15 + R() * 0.5] }
    const p = ball(u < 0.8 ? 3.4 : 3.6 + R() * 5)
    return [NET.x + p[0], NET.y + p[1], NET.z + p[2], R() * 0.28]
  },
  flat(i) { // what is left when all structure is gone
    const row = i % 34, w = Math.floor(R() * 70)
    return [(w / 70 - 0.5) * 24 + R() * 0.2 + (row % 2) * 0.17, (row / 33 - 0.5) * 12, NET.z + 1, R() < 0.3 ? 0 : 0.12 + R() * 0.3]
  }
}

/* [from, to, start, end, swirl], in scene units */
export const MORPHS = [
  ['rose', 'lattice', 1.5, 2.15, 1.2], ['lattice', 'bell', 3.9, 4.5, 0.7], ['bell', 'hall', 7.82, 8.22, 0.5],
  ['hall', 'net', 8.9, 9.22, 1.4], ['net', 'flat', 9.58, 9.94, 0.4], ['flat', 'hall', 11.3, 11.5, 0], ['hall', 'lattice', 12.62, 13.05, 0.8]
]

/* camera: [p, x, y, z, target x, y, z, roll] */
export const CAM = [
  [0, 1.3, 1, 8.3, 0, 0, 0, 0.05], [0.6, 0.6, 1.7, 7.4, 0, 0, 0, 0], [1.2, -0.1, 2.6, 5.4, 0, 0, 0, 0],
  [1.55, 0, 1.5, 2.8, 0, 0, -0.6, -0.05], [1.85, 0, 0.35, 0.6, 0, 0, -5, -0.25],
  [2.2, 0.5, 0.5, -1.6, 0.2, 0, CZ, 0], [2.85, -1.1, 0.9, -2.6, 0, 0, CZ, 0.05], [3.2, -0.3, 0.45, -4, 0, 0.1, CZ, 0], [3.85, 0.4, 0.2, -4.5, 0, 0, CZ, 0],
  [4.3, 0.9, 0.1, -2.7, 0.5, 0.1, CZ, 0], [4.8, 0.75, -0.55, -2.5, 0.6, 0.3, CZ, 0], [5.2, 1.2, 2.2, 0.4, 0, 0, CZ, 0], [5.85, -1.4, 1.9, 0.5, 0, 0.1, CZ, 0],
  [6.2, -0.7, -0.5, 0.2, 0, 0.15, CZ, 0], [6.9, 0.5, -0.45, -0.2, 0.1, 0.2, CZ, 0], [7.3, 0.9, -0.5, -0.8, 0.2, 0.25, CZ, 0], [7.8, 0.4, -0.45, -1.4, 0, 0, -14, 0],
  [8.15, 0.1, 0, -0.8, 0, 0.1, -20, 0], [8.8, 0, 0.1, -14, 0, 0.15, DOOR, 0], [9, 0, 0.1, -24.8, 0, 0.1, -34, 0],
  [9.22, 0, 0.3, -25.2, -2, 0, -34, 0.06], [9.58, 1, 0.6, -25.2, -1.7, 0, -34, 0], [9.95, 0, 0, -24.5, 0, 0, -34, 0], [11.28, 0, 0, -24.5, 0, 0, -34, 0],
  [11.5, 0.1, 0.25, -0.6, 0, 0.1, -20, 0], [12.5, 0, 0.15, -6, 0, 0.1, -20, 0], [12.9, 1, 0.8, -0.9, 0, 0, CZ, 0], [14, -0.9, 0.4, -0.9, 0, 0, CZ, 0]
]
/* the payment: one light that travels through every scene */
const SITE = [0.02, 0.05, -5.8]
export const LIGHT = [
  [0, 0, 0.42, 0.62], [1.5, 0, 0.42, 0.62], [2.1, ...SITE], [3.85, ...SITE], [4.35, ...LEAF], [7.75, ...LEAF],
  [8.15, 0.15, -0.35, -9], [8.8, 0.1, -0.3, -20], [9, 0, 0, -30], [9.25, ...PEER], [12.6, ...PEER], [12.7, ...SITE], [14, ...SITE]
]

/** Monotone cubic through keyframes: smooth, never past a key. */
export function track(rows, p, out) {
  let i = 0
  while (i < rows.length - 2 && p >= rows[i + 1][0]) i++
  const a = rows[i], b = rows[i + 1], z = rows[i - 1] || a, c = rows[i + 2] || b
  const h = b[0] - a[0], t = clamp((p - a[0]) / h), t2 = t * t, t3 = t2 * t
  const tame = (m, d) => (d === 0 || m * d < 0 ? 0 : Math.abs(m) > 3 * Math.abs(d) ? 3 * d : m)
  for (let k = 1; k < a.length; k++) {
    const d = (b[k] - a[k]) / h
    const da = tame((b[k] - z[k]) / (b[0] - z[0] || 1), d), db = tame((c[k] - a[k]) / (c[0] - a[0] || 1), d)
    out[k - 1] = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * da + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * h * db
  }
  return out
}

/* ---------- hairlines: position, brightness, and place along the line (for pulses; 9 = never) ---------- */
function lines(build) {
  const P = [], B = [], T = []
  const seg = (a, b, ba = 0.4, bb = ba, ta = 9, tb = ta) => { P.push(...a, ...b); B.push(ba, bb); T.push(ta, tb) }
  const poly = (pts, b = 0.4, pulse = false) => {
    const n = pts.length - 1, f = (k) => (typeof b === 'function' ? b(k / n) : b)
    for (let i = 1; i <= n; i++) seg(pts[i - 1], pts[i], f(i - 1), f(i), pulse ? (i - 1) / n : 9, pulse ? i / n : 9)
  }
  build(seg, poly)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 1))
  g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1))
  return g
}
const steps = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
const circle = (r, z, q, sy = 1) => steps(140, (t) => new THREE.Vector3(Math.cos(t * TAU) * r, Math.sin(t * TAU) * r * sy, z).applyQuaternion(q).toArray())

export const makeLines = () => ({
  rose: lines((seg, poly) => {
    const L = (17 * Math.PI) / 30
    for (let k = 0; k < 30; k++) poly(steps(25, (t) => rose(1, -TAU + (k + t) * L).toArray()), 0.2)
    for (const r of [2.15, 2.3]) poly(circle(r, -0.5, TILT), 0.26)
  }),
  orbit: lines((seg, poly) => {
    for (let k = 0; k < 4; k++) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5 + k * 0.8, k * 0.9, k * 0.4))
      poly(circle(2.9 + k * 0.35, 0, q, 0.82), (t) => 0.07 + 0.2 * Math.max(0, Math.sin(t * TAU + k)) ** 3, true)
    }
  }),
  // everyone who watches a reused address
  shell: lines((seg) => {
    const p = new THREE.IcosahedronGeometry(3.7, 2).attributes.position, at = (i) => [p.getX(i), p.getY(i), p.getZ(i)]
    for (let i = 0; i < p.count; i += 3) for (const [a, b] of [[0, 1], [1, 2]]) if (R() < 0.72) seg(at(i + a), at(i + b), 0.05 + R() * 0.2, 0.02 + R() * 0.2)
  }),
  beams: lines((seg) => {
    for (let k = 0; k < 22; k++) { const v = ball(1); seg(v.map((x) => x * 9), v.map((x, i) => x * 0.5 + [0, 0.42, 0.62][i]), 0, 0.5, 0, 1) }
  }),
  streak: lines((seg) => {
    for (let k = 0; k < 900; k++) { const a = R() * TAU, r = 0.35 + R() * 4.5, z = 2.5 - R() * 13, x = Math.cos(a) * r, y = Math.sin(a) * r, b = R() * R(); seg([x, y, z], [x * 1.02, y * 1.02, z - 0.15 - R() * 0.8], b, b * 0.2) }
  }),
  lattice: lines((seg) => {
    for (let j = -4; j <= 4; j++) for (let k = -5; k <= 5; k++) { const b = 0.05 + R() * 0.13; seg(site(-8, j, k), site(8, j, k), b); if (R() < 0.35) seg(site(j, -5, k), site(j, 5, k), b * 0.7) }
    for (let m = 0; m < 8; m++) for (const bit of [1, 2, 4]) if (!(m & bit)) { // one lit cell
      const c = (q) => site(-2 + (q & 1), 1 + ((q >> 1) & 1), 2 + ((q >> 2) & 1)); seg(c(m), c(m | bit), 0.75)
    }
  }),
  bell: lines((seg, poly) => {
    for (let k = 0; k < 132; k++) poly(steps(20, (t) => bell((k / 132) * TAU, 0.06 + 0.94 * t)), (t) => 0.04 + 0.22 * t * t, true)
    for (const v of [0.42, 1]) poly(steps(132, (t) => bell(t * TAU, v)), v === 1 ? 0.16 : 0.22)
  }),
  path: lines((seg, poly) => {
    poly([[0, 3.4, CZ], ...steps(24, (t) => bell(LEAF_A + Math.sin(t * 41) * 0.06 * (1 - t), 0.02 + 0.98 * t))], (t) => 0.5 + 0.5 * t, true)
  }),
  hall: lines((seg, poly) => {
    for (const s of [-1, 1]) {
      for (let j = 0; j < 7; j++) { const y = FLOOR + 0.25 + j * 0.72; seg([s * 2.25, y, 2], [s * 2.25, y, DOOR], 0.34); seg([s * 3.15, y, 2], [s * 3.15, y, DOOR], 0.12, 0.34) }
      for (let k = 0; k < 34; k++) {
        const z = 1.6 - k * 0.8, x = s * 2.28, z0 = z - 0.08, z1 = z0 - 0.62, cz = (z0 + z1) / 2
        seg([s * 2.25, FLOOR, z], [s * 2.25, FLOOR + 4.6, z], 0.16)
        for (let j = 0; j < 6; j++) { // each bay holds one block: a frame, and a diamond inside it
          const y = FLOOR + 0.33 + j * 0.72, top = y + 0.54, cy = y + 0.27, r = 0.17, b = R() < 0.1 ? 0.7 : 0.16
          poly([[x, y, z0], [x, top, z0], [x, top, z1], [x, y, z1], [x, y, z0]], b)
          if (k < 22) poly([[x, cy + r, cz], [x, cy, cz + r], [x, cy - r, cz], [x, cy, cz - r], [x, cy + r, cz]], b * 1.1)
        }
      }
    }
    poly([[-0.92, FLOOR, DOOR], [-0.92, FLOOR + 2.5, DOOR], [0.92, FLOOR + 2.5, DOOR], [0.92, FLOOR, DOOR]], 1)
  }),
  net: lines((seg, poly) => {
    PEERS.forEach((a, i) => PEERS.forEach((b, j) => { if (j > i && a.distanceTo(b) < 2.75) poly(steps(14, (t) => a.clone().lerp(b, t).setLength(3.4).add(NET).toArray()), 0.26, true) }))
  })
})
