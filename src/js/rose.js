// The rose as plain numbers, shared by the film and by the figures on the inner pages.
// One surface: x runs from heart to rim, th winds outwards petal by petal. The flower faces +z.
const TAU = Math.PI * 2
export const TH0 = -TAU, TH1 = 15 * Math.PI, SIZE = 2.15

export function rose(x, th) {
  const phi = (Math.PI / 2) * Math.exp(-th / (8 * Math.PI)), m = (((3.6 * th) % TAU) + TAU) % TAU
  const X = 1 - 0.5 * (1.25 * (1 - m / Math.PI) ** 2 - 0.25) ** 2
  const y = 1.95653 * x * x * (1.27689 * x - 1) ** 2 * Math.sin(phi), r = X * (x * Math.sin(phi) + y * Math.cos(phi))
  return [r * Math.sin(th) * SIZE, r * Math.cos(th) * SIZE, (X * (x * Math.cos(phi) - y * Math.sin(phi)) - 0.42) * SIZE]
}

/* How high the topmost petal is over each spot, so that petals underneath can be left dark. */
const C = 150, SPAN = 2.5
let top
const cell = (v) => Math.min(C - 1, Math.max(0, Math.floor((v / SPAN + 1) * 0.5 * C)))
function heights() {
  top = new Float32Array(C * C).fill(-9)
  for (let j = 0; j <= 900; j++) for (let i = 0; i <= 56; i++) {
    const p = rose(i / 56, TH0 + (j / 900) * (TH1 - TH0)), k = cell(p[1]) * C + cell(p[0])
    if (p[2] > top[k]) top[k] = p[2]
  }
}
/** 1 on the petal you would see from the front, falling to 0 on what lies beneath it. */
export function seen(p) {
  if (!top) heights()
  return Math.max(0, 1 - Math.max(0, top[cell(p[1]) * C + cell(p[0])] - p[2] - 0.05) / 0.16)
}
/** How squarely the petal faces the light, 0 to 1. */
export function facing(x, th) {
  const e = 0.012, p = rose(x, th), a = rose(Math.min(1, x + e), th), b = rose(x, th + e)
  const u = [a[0] - p[0], a[1] - p[1], a[2] - p[2]], v = [b[0] - p[0], b[1] - p[1], b[2] - p[2]]
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1
  return Math.abs((n[0] * -0.42 + n[1] * 0.5 + n[2] * 0.76) / l)
}
/** One point of light on the flower: [x, y, z, brightness]. R is a random source. */
export function petal(R) {
  const rim = R() < 0.22
  let p, x, th, s = 0
  for (let k = 0; k < 4 && s < 0.5; k++) { x = rim ? 0.98 + R() * 0.02 : Math.sqrt(R()); th = TH0 + R() * (TH1 - TH0); p = rose(x, th); s = seen(p) }
  const b = rim ? 0.55 + R() * 0.45 : 0.04 + 0.85 * facing(x, th) ** 3.4 * (0.4 + 0.6 * x) * (0.6 + R() * 0.4)
  return [...p, b * (0.1 + 0.9 * s)]
}
