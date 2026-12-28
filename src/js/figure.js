// The moving figure at the top of each inner page: one cloud of points per page, moved entirely by the graphics card.
// Plain WebGL, so these pages don't load the film's 3D library. <canvas class="fig" data-fig="curve|veil|check|blocks|loose">
import { petal } from './rose.js'
import { calm } from './ui.js'

const TAU = Math.PI * 2
let seed = 11 // the same figure on every visit
const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const G = () => (R() + R() + R() - 1.5) / 1.5
const curve = (y, z) => [(Math.cbrt(y * y - 7) - 0.5) * 0.62, y * 0.4, z]

/* make: a point's [x, y, z, brightness, and four numbers of its own]. glsl: may move v and its brightness b before (pre)
   or after (post) the spin; o is the point's own numbers, t the time. */
const SHAPES = {
  // Protocol: secp256k1, the curve behind every wallet key, with a point walking along it
  curve: {
    n: 5200, turn: [0.5, 0.28], sway: 0.35,
    make: (i) => { const k = i % 17, y = 5.4 * (R() < 0.5 ? -1 : 1) * R() ** 0.85, p = curve(y, (k - 8) * 0.17); return [p[0] + G() * 0.012, p[1] + G() * 0.012, p[2], (k === 0 || k === 16 ? 0.8 : 0.14 + R() * 0.42) * (1 - (Math.abs(y) / 5.4) ** 4 * 0.9)] },
    light: (t) => curve(Math.sin(t * 0.35) * 4.2, 1.36)
  },
  // Why privacy: the payment stays in plain sight, the half that says whose it is never settles
  veil: {
    n: 9000, turn: [0.5, 0], spin: 0.05,
    make: () => { const p = petal(R); p[3] *= 1.1; return [...p, R(), R() * TAU] },
    post: 'float e = clamp((v.x+.15)/1.1, 0., 1.), a = e*e*(.5+o.x*1.7), s = t*(.25+o.x*.5)+o.y; v.x += a*(.55+.45*sin(s)); v.y += a*cos(s*1.3)*.7; b *= 1.-e*.55*(.6+.4*sin(s*3.));',
    light: () => [0, 0.42, 0.62]
  },
  // Research: a sphere of samples and the check that passes over all of them
  check: {
    n: 5200, turn: [0.32, 0], spin: 0.09, upright: true,
    make: (i, n) => { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r * 2.05, y * 2.05, Math.sin(a) * r * 2.05, 0.24 + (i % 21 ? 0 : 0.36)] },
    post: 'float d = v.y-sin(t*.45)*1.8, w = exp(-d*d*60.); b = b*(v.z > 0. ? 1. : .45) + w*(v.z > 0. ? .85 : .3); v.xz *= 1.+w*.045;',
    ring: (t) => Math.sin(t * 0.45) * 1.8
  },
  // Explorer: blocks, each tied to the one before, coming in from the right
  blocks: {
    n: 5200, turn: [0.36, -0.62], sway: 0.16, fit: 0.84,
    make: (i) => {
      const k = i % 6, u = R(), h = 0.4, a = Math.floor(R() * 3), side = () => (R() < 0.5 ? -h : h), along = () => (R() - 0.5) * 2 * h
      if (u < 0.1) return [0.4 + R() * 0.38, G() * 0.02, G() * 0.02, 0.5 + R() * 0.4, k]
      const c = u < 0.78 ? [along(), side(), side()] : [side(), along(), along()], p = [c[a], c[(a + 1) % 3], c[(a + 2) % 3]]
      return [...p, u < 0.78 ? 0.45 + R() * 0.5 : 0.07 + R() * 0.12, k]
    },
    pre: 'float s = mod(o.x-t*.22, 6.); v.x += (s-2.7)*1.18; b *= clamp(s/.7, 0., 1.)*clamp((5.7-s)/.7, 0., 1.);'
  },
  // Not found: the rose, coming apart and finding itself again
  loose: {
    n: 7400, turn: [0.5, 0], spin: 0.06,
    make: () => { const p = petal(R), a = R() * TAU, b = Math.acos(2 * R() - 1), r = 0.5 + R() * 1.3; return [...p, r * Math.sin(b) * Math.cos(a), r * Math.cos(b), r * Math.sin(b) * Math.sin(a), R()] },
    pre: 'float w = smoothstep(0., 1., 1.35*(.5-.5*cos(t*.32-2.7))-o.w*.35); v += o.xyz*w; b *= 1.-w*.35;'
  }
}

const VERT = (s) => `precision highp float; attribute vec4 p, o; attribute float n; uniform float t, k, born, kind, spin; uniform vec2 turn, res; varying float vB, vK;
void main(){
  vec3 v = p.xyz; float b = p.w; vK = kind;
  if (kind < .5) { ${s.pre || ''} }
  float cs = cos(spin), ss = sin(spin); ${s.upright ? 'v.xz = vec2(v.x*cs+v.z*ss, v.z*cs-v.x*ss);' : 'v.xy = vec2(v.x*cs-v.y*ss, v.x*ss+v.y*cs);'}
  if (kind < .5) { ${s.post || ''} v *= 1.+(1.-born)*(.5+mod(n, 13.)*.12); b *= (.8+.2*sin(t*(.7+mod(n, 7.)*.2)+n))*born; }
  float ca = cos(turn.x), sa = sin(turn.x), cb = cos(turn.y), sb = sin(turn.y);
  v.xz = vec2(v.x*cb+v.z*sb, v.z*cb-v.x*sb); v.yz = vec2(v.y*ca+v.z*sa, v.z*ca-v.y*sa);
  float f = 7./(7.-v.z); gl_Position = vec4(v.xy*f*k*2./res, 0., 1.);
  gl_PointSize = kind > .5 ? k*2.*f : max(1.5, (mod(n, 37.) < .5 ? 3.4 : 1.25+b*1.15)*f*k*.032); vB = clamp(b, 0., 1.);
}`
const FRAG = `precision highp float; varying float vB, vK; uniform float born;
void main(){
  vec3 lo = vec3(.64,.165,.282), mid = vec3(1.,.478,.408), hi = vec3(1.,.89,.847), c = mix(mix(lo, mid, smoothstep(.05,.5,vB)), hi, smoothstep(.5,1.,vB));
  float a; if (vK > 1.5) a = .4*born; else { float r = length(gl_PointCoord*2.-1.); if (r > 1.) discard; a = vK > .5 ? (exp(-r*r*260.)*1.3+exp(-r*7.)*.42)*(1.-r)*born : exp(-r*r*3.2)*(.2+vB*1.05); }
  gl_FragColor = vec4((vK > 1.5 ? mid : c)*a, a*.6);
}`

function start(canvas) {
  const s = SHAPES[canvas.dataset.fig], gl = s && canvas.getContext('webgl', { antialias: false, depth: false, powerPreference: 'low-power' }); if (!gl) return
  const n = Math.round(s.n * (innerWidth < 760 ? 0.6 : 1)), prog = gl.createProgram()
  for (const [type, text] of [[gl.VERTEX_SHADER, VERT(s)], [gl.FRAGMENT_SHADER, FRAG]]) { const o = gl.createShader(type); gl.shaderSource(o, text); gl.compileShader(o); gl.attachShader(prog, o) }
  gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
  gl.useProgram(prog); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
  const D = new Float32Array(n * 9), ring = new Float32Array(91 * 9), at = ['p', 'o', 'n'].map((k) => gl.getAttribLocation(prog, k)), U = Object.fromEntries(['t', 'k', 'born', 'kind', 'spin', 'turn', 'res'].map((k) => [k, gl.getUniformLocation(prog, k)]))
  for (let i = 0; i < n; i++) { D.set(s.make(i, n), i * 9); D[i * 9 + 8] = i }
  const buf = (d) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); return b }
  const use = (b) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); [[4, 0], [4, 16], [1, 32]].forEach(([c, o], i) => { if (at[i] >= 0) { gl.enableVertexAttribArray(at[i]); gl.vertexAttribPointer(at[i], c, gl.FLOAT, false, 36, o) } }) }
  const points = buf(D), extra = buf(ring)
  let w = 0, h = 0, on = false, id = 0, last = 0, t = 6, mx = 0, my = 0, tx = 0, ty = 0, born = calm ? 1 : 0

  function size() { const d = Math.min(devicePixelRatio || 1, 1.75); w = canvas.width = Math.round(canvas.clientWidth * d); h = canvas.height = Math.round(canvas.clientHeight * d); gl.viewport(0, 0, w, h) }
  function draw() {
    if (!w || !h) return
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform1f(U.t, t); gl.uniform1f(U.k, (Math.min(w, h) / 5.1) * (s.fit || 1)); gl.uniform1f(U.born, 1 - (1 - born) ** 3); gl.uniform1f(U.spin, ((s.spin || 0) * t) % TAU)
    gl.uniform2f(U.turn, s.turn[0] + my * 0.18, s.turn[1] + (s.sway ? Math.sin(t * 0.16) * s.sway : 0) + mx * 0.3); gl.uniform2f(U.res, w, h)
    gl.uniform1f(U.kind, 0); use(points); gl.drawArrays(gl.POINTS, 0, n)
    if (!s.light && !s.ring) return
    if (s.light) ring.set([...s.light(t), 1])
    else { const y = s.ring(t), r = Math.sqrt(2.16 ** 2 - y * y); for (let i = 0; i < 91; i++) ring.set([Math.cos((i / 90) * TAU) * r, y, Math.sin((i / 90) * TAU) * r, 0.5], i * 9) }
    use(extra); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ring); gl.uniform1f(U.kind, s.light ? 1 : 2); gl.drawArrays(s.light ? gl.POINTS : gl.LINE_STRIP, 0, s.light ? 1 : 91)
  }
  const frame = (now) => {
    id = 0; if (!on || document.hidden) return
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; t += dt; born = Math.min(1, born + dt / 1.4)
    mx += (tx - mx) * 0.05; my += (ty - my) * 0.05; draw(); id = requestAnimationFrame(frame)
  }
  const go = () => { if (calm) return draw(); last = 0; if (!id) id = requestAnimationFrame(frame) }
  new ResizeObserver(() => { size(); draw() }).observe(canvas)
  new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on) go() }).observe(canvas)
  document.addEventListener('visibilitychange', () => on && !document.hidden && go())
  if (!calm && matchMedia('(hover:hover)').matches) addEventListener('pointermove', (e) => { tx = e.clientX / innerWidth - 0.5; ty = e.clientY / innerHeight - 0.5 }, { passive: true })
}
document.querySelectorAll('canvas[data-fig]').forEach(start)
