// The film: one cloud of points that becomes a rose, the curve behind every wallet key, a wall of
// addresses, a bell over dark water, a hall of blocks, a network of peers and a ledger without names. One WebGL canvas, driven by a single number, p.
import * as THREE from 'three'
import { FORMS, MORPHS, CAM, LIGHT, FLOOR, ROSE_AXIS, R, reseed, ss, bump, track, makeLines } from './film-world.js'

THREE.ColorManagement.enabled = false // the shaders work in display colour
const PAL = { lo: new THREE.Color(0xa32a48), mid: new THREE.Color(0xff7a68), hi: new THREE.Color(0xffe3d8), ink: 0x0a0607 }

const COLOR = /* glsl */ `
uniform vec3 cLo, cMid, cHi; uniform float uNet;
vec3 tint(float b){ vec3 c = mix(cLo, cMid, smoothstep(.05,.5,b)); c = mix(c, cHi, smoothstep(.5,1.,b)); float g = dot(c, vec3(.3,.59,.11)); return mix(c, vec3(g)*vec3(.86,.8,.8), uNet); }`
const ROT = /* glsl */ `vec3 rot(vec3 v, vec3 k, float a){ float c = cos(a), s = sin(a); return v*c + cross(k,v)*s + k*dot(k,v)*(1.-c); }`

const POINT_V = /* glsl */ `
precision highp float; precision highp sampler2D;
uniform sampler2D tA, tB; uniform float uMix, uSwirl, uTime, uPx, uFlip, uFloor, uSpinA, uSpinB, uIn, uNet, uDim, uFar; uniform vec3 uAxis;
in vec2 ref; in vec4 seed; out float vB, vA; ${ROT}
void main(){
  vec4 a = texture(tA, ref), b = texture(tB, ref);
  a.xyz = rot(a.xyz, uAxis, uSpinA); b.xyz = rot(b.xyz, uAxis, uSpinB);
  float t = clamp(uMix*1.55 - seed.x*.55, 0., 1.); t = t*t*(3.-2.*t);
  vec3 p = mix(a.xyz, b.xyz, t);
  p += sin(3.14159*t) * uSwirl * (seed.yzw - .5) * 2.4;
  p += .012 * sin(uTime*(.4+seed.yzw) + seed.zwy*6.28);
  float e = clamp((1.-uIn)*1.7 - seed.y*.7, 0., 1.);            // arrival: the cloud gathers
  p = mix(p, (seed.yzw-.5)*vec3(15.,9.,12.), e*e);
  float br = mix(a.w, b.w, t);
  br *= .72 + .28*sin(uTime*(.6+seed.y*1.8) + seed.z*6.28);
  br = mix(br, br*step(.45, fract(seed.w*7. + floor(uTime*7.+seed.x*9.)*.37)), uNet);
  if (uFlip > .5) { p.y = 2.*uFloor - p.y; p.x += .05*sin(p.y*9.+uTime*1.3); p.y -= seed.y*.25; br *= .34; }
  vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
  float d = -mv.z, hot = step(.972, seed.x);
  float s = (.014 + .02*seed.z + hot*.022) * uPx / max(d, .05);
  vA = min(1., s/1.5) * smoothstep(.12, .7, d) * smoothstep(uFar, uFar*.4, d) * (1.-e*.5) * uDim;
  gl_PointSize = clamp(s, 1.5, 22.); vB = clamp(br + hot*.35, 0., 1.);
}`
const POINT_F = /* glsl */ `
precision highp float; in float vB, vA; out vec4 o; ${COLOR}
void main(){ vec2 q = gl_PointCoord*2.-1.; float r = dot(q,q); if (r > 1.) discard; o = vec4(tint(vB)*exp(-r*3.2)*vA*(.25+vB*1.15), 1.); }`

const LINE_V = /* glsl */ `
precision highp float; uniform float uFlip, uFloor, uSpin; uniform vec3 uAxis; in float aB, aT; out float vB, vT, vD; ${ROT}
void main(){ vec3 p = rot(position, uAxis, uSpin); if (uFlip > .5) p.y = 2.*uFloor - p.y; vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; vD = -mv.z; vB = aB; vT = aT; }`
const LINE_F = /* glsl */ `
precision highp float; uniform float uOp, uPulse, uFlip, uFar; in float vB, vT, vD; out vec4 o; ${COLOR}
void main(){ float pu = uPulse < 0. ? 0. : exp(-pow((vT-uPulse)*16.,2.)); float a = uOp*smoothstep(.1,.9,vD)*smoothstep(uFar,uFar*.35,vD)*mix(1.,.3,uFlip); o = vec4(tint(clamp(vB+pu*.7,0.,1.))*(vB*.75+pu)*a, 1.); }`

const BACK_F = /* glsl */ `
precision highp float; uniform vec2 uRes, uC; uniform float uHor, uWater, uTime, uDoor; out vec4 o; ${COLOR}
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec2 uv = gl_FragCoord.xy/uRes; float asp = uRes.x/uRes.y; vec3 c = vec3(.039,.0235,.0275);
  vec2 q = vec2((uv.x-uC.x)*asp, uv.y-uC.y);
  float tn = 1.-uNet, hz = n(q*1.7+vec2(uTime*.018,-uTime*.011))*.6 + n(q*4.1-vec2(uTime*.03,uTime*.014))*.28 + n(q*9.3+uTime*.02)*.12;
  c += cLo*tn*(.085*exp(-dot(q,q)*2.6) + .17*smoothstep(.34,.86,hz)*exp(-dot(q,q)*1.15)*(1.-uWater*.7)); // light behind the subject, and haze that catches it
  if (uWater > .001) {
    float y = uv.y - uHor, x = q.x, w;
    if (y > 0.) { float cl = n(vec2(x*1.6+uTime*.012, y*15.))*.65 + n(vec2(x*4.-uTime*.01, y*34.))*.35; w = exp(-y*15.)*exp(-x*x*2.2)*(.5+.62*cl) + .2*exp(-y*3.4)*exp(-x*x*.9)*(.6+.6*cl); }
    else { float d = -y; float rp = n(vec2(x*3./(d+.04), 1.6/(d+.012)+uTime*.5))*.65 + n(vec2(x*11./(d+.05), 5./(d+.015)-uTime*.8))*.55;
      float path = exp(-x*x/(.012+d*.34)); rp = mix(rp, n(vec2(x*26., d*95.-uTime*1.1))*.55 + n(vec2(x*60., d*190.+uTime*.7))*.5, smoothstep(.1,.3,d));
      w = (exp(-d*6.)*.5*exp(-x*x*1.9) + path*(.1+.7*exp(-d*4.6)))*smoothstep(.22,1.05,rp)*1.25 + .05*exp(-d*3.)*exp(-x*x); }
    w *= 1.-.45*exp(-abs(y)*210.);                              // the line where the sky meets the water
    vec3 g = mix(cLo*.8, cMid, smoothstep(.2,.95,w)); g = mix(g, cHi, smoothstep(.85,1.5,w)); g = mix(g, vec3(dot(g,vec3(.33)))*.9, uNet);
    c += g*w*uWater*.74;
  }
  c += cHi*uDoor*exp(-dot(q,q)*26.)*.16;
  c += (h(gl_FragCoord.xy+fract(uTime)*61.)-.5)/190.;            // dither, so the dark never bands
  o = vec4(c,1.);
}`
const NOTE_V = /* glsl */ `precision highp float; uniform float uPx, uS; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*mv; gl_PointSize = clamp(uS*uPx/max(-mv.z,.2), 26., 420.); }`
const NOTE_F = /* glsl */ `precision highp float; uniform float uOp, uTime; uniform vec3 cHi, cMid; out vec4 o;
void main(){ vec2 q = gl_PointCoord*2.-1.; float r = length(q); if (r > 1.) discard; float f = 1.-r;
  float core = exp(-r*r*260.)*1.6 + exp(-r*r*34.)*.5, halo = exp(-r*5.5)*.34*f, ray = (exp(-abs(q.y)*90.)*exp(-abs(q.x)*6.) + exp(-abs(q.x)*90.)*exp(-abs(q.y)*8.))*.35*f;
  o = vec4((vec3(1.,.97,.95)*core + cHi*ray + cMid*halo)*uOp*(.92+.08*sin(uTime*2.)), 1.); }`

export function createFilm(canvas, { label } = {}) {
  let gl
  try { gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }) } catch { document.documentElement.classList.add('no-gl'); return null }
  gl.setClearColor(PAL.ink, 1); gl.autoClear = false; gl.debug.checkShaderErrors = import.meta.env.DEV; // waiting for that answer stalls the first paint
  gl.outputColorSpace = THREE.LinearSRGBColorSpace
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  const small = Math.min(innerWidth, innerHeight) < 600, S = small ? 132 : 208, N = S * S

  /* every formation is a small float texture; a point reads two of them and travels between */
  const tex = {}, names = Object.keys(FORMS)
  const form = (name) => { // built when first needed, each from its own seed, so the order never changes the picture
    if (tex[name]) return tex[name]
    reseed(101 + names.indexOf(name) * 977)
    const d = new Float32Array(N * 4), order = Array.from({ length: N }, (_, i) => i)
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]] }
    for (let i = 0; i < N; i++) d.set(FORMS[name](i, N), order[i] * 4)
    const t = tex[name] = new THREE.DataTexture(d, S, S, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true
    return t
  }
  form('rose'); reseed(7)
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 60)), rest = () => { const n = names.find((k) => !tex[k]); if (n) { form(n); idle(rest) } }
  setTimeout(() => idle(rest), 900)
  const geo = new THREE.BufferGeometry(), ref = new Float32Array(N * 2), sd = Float32Array.from({ length: N * 4 }, R)
  for (let i = 0; i < N; i++) { ref[i * 2] = ((i % S) + 0.5) / S; ref[i * 2 + 1] = (Math.floor(i / S) + 0.5) / S }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
  geo.setAttribute('ref', new THREE.BufferAttribute(ref, 2)); geo.setAttribute('seed', new THREE.BufferAttribute(sd, 4))

  const val = (o) => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]))
  const all = val({ cLo: PAL.lo, cMid: PAL.mid, cHi: PAL.hi, uNet: 0, uTime: 0, uPx: 900, uFloor: FLOOR, uFar: 24 })
  const mat = (vertexShader, fragmentShader, u, o = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms: { ...all, ...u }, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true, ...o })
  const scene = new THREE.Scene(), mirror = new THREE.Scene(), back = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, 0.05, 80)
  const add = (obj, to = scene) => { obj.frustumCulled = false; to.add(obj); return obj }

  const pu = val({ tA: tex.rose, tB: tex.rose, uMix: 0, uSwirl: 1, uSpinA: 0, uSpinB: 0, uAxis: ROSE_AXIS, uIn: 0, uDim: 1 })
  add(new THREE.Points(geo, mat(POINT_V, POINT_F, { ...pu, ...val({ uFlip: 0 }) })))
  add(new THREE.Points(geo, mat(POINT_V, POINT_F, { ...pu, ...val({ uFlip: 1 }) })), mirror)
  const L = {}
  for (const [k, g] of Object.entries(makeLines())) {
    const u = val({ uOp: 0, uPulse: -1, uSpin: 0, uAxis: k === 'rose' ? ROSE_AXIS : new THREE.Vector3(0, 1, 0) })
    L[k] = { u, objs: [add(new THREE.LineSegments(g, mat(LINE_V, LINE_F, { ...u, ...val({ uFlip: 0 }) })))] }
    if (['bell', 'path', 'hall'].includes(k)) L[k].objs.push(add(new THREE.LineSegments(g, mat(LINE_V, LINE_F, { ...u, ...val({ uFlip: 1 }) })), mirror))
  }
  const bu = val({ uRes: new THREE.Vector2(1, 1), uC: new THREE.Vector2(0.6, 0.5), uHor: 0.5, uWater: 0, uDoor: 0 })
  add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat('void main(){ gl_Position = vec4(position.xy, 0., 1.); }', BACK_F, bu, { blending: THREE.NoBlending })), back)
  const light = (uS) => {
    const u = val({ uOp: 0, uS }), g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3))
    return { u, o: add(new THREE.Points(g, mat(NOTE_V, NOTE_F, u))) }
  }
  const note = light(0.95), spent = light(0.8)
  spent.o.position.set(-1.5, FLOOR + 0.03, -3.6)

  const s = { p: 0, want: 0, net: 0, wantNet: 0, mx: 0, my: 0, tx: 0, ty: 0, t: 0, inn: 0, on: true, w: 1, h: 1, wide: true, flash: 0 }
  const c = new Array(7), n3 = new Array(3), v = new THREE.Vector3(), look = new THREE.Vector3()
  let dpr = Math.min(devicePixelRatio || 1, small ? 1.6 : 1.75)
  function size() {
    s.w = canvas.clientWidth || innerWidth; s.h = canvas.clientHeight || innerHeight; s.wide = s.w > s.h && s.w > 760
    gl.setPixelRatio(dpr); gl.setSize(s.w, s.h, false)
  }

  /** Draws the moment p. `photo` frames it centred, for the card. Returns how lit the payment is. */
  function draw(p, w = s.w, h = s.h, photo = false) {
    const t = s.t, wide = photo || s.wide
    let m = null
    for (const x of MORPHS) if (p >= x[2]) m = x
    const on = m && p < m[3], A = on ? m[0] : m ? m[1] : 'rose', B = on ? m[1] : A
    const spin = t * 0.07 + Math.min(p, 2) * 0.9
    pu.tA.value = form(A); pu.tB.value = form(B); pu.uMix.value = on ? (p - m[2]) / (m[3] - m[2]) : 0; pu.uSwirl.value = on ? m[4] : 0
    pu.uSpinA.value = A === 'rose' ? spin : 0; pu.uSpinB.value = B === 'rose' ? spin : 0

    track(CAM, p, c); track(LIGHT, p, n3)
    look.set(c[3], c[4], c[5]); cam.position.set(c[0], c[1], c[2])
    const whole = p < 1.4 || (p > 2 && p < 3) || (p > 4.3 && p < 7.6) || (p > 9.1 && p < 9.7) || p > 11.4 // scenes whose subject must fit a narrow screen
    if (!wide && whole) cam.position.sub(look).multiplyScalar(1.3).add(look)
    cam.position.x += s.mx * 0.22; cam.position.y += s.my * 0.14
    if (p > 4 && p < 9) cam.position.y = Math.max(cam.position.y, FLOOR + 0.12)
    cam.up.set(Math.sin(c[6]), Math.cos(c[6]), 0); cam.lookAt(look)
    cam.fov = photo ? 34 : wide ? 42 : 52; cam.aspect = w / h
    // the subject stands right of centre on wide screens and above centre on narrow ones; the record is centred
    const off = photo ? 0 : 1 - bump(9.58, 9.95, 11.3, 11.5, p), ox = wide ? 0.1 * off : 0, oy = wide ? 0 : 0.17 * off
    cam.setViewOffset(w, h, -ox * w, oy * h, w, h); cam.updateMatrixWorld()
    all.uPx.value = (h * gl.getPixelRatio()) / (2 * Math.tan((cam.fov * Math.PI) / 360)); all.uTime.value = t; all.uFar.value = 24 + 22 * (bump(7.9, 8.2, 8.95, 9.05, p) + bump(9.6, 9.9, 11.3, 11.4, p) * 0.5); all.uNet.value = s.net

    const O = (k, op, pulse = -1) => { L[k].u.uOp.value = op; L[k].u.uPulse.value = pulse; for (const o of L[k].objs) o.visible = op > 0.004 }
    const inn = s.inn * s.inn, up = 1 - ((t * 0.35) % 1.25)
    L.rose.u.uSpin.value = spin; L.orbit.u.uSpin.value = t * 0.05; L.shell.u.uSpin.value = -t * 0.04
    const bloom = 1 - ss(1.4, 1.7, p) + bump(11.35, 11.42, 12.6, 12.85, p)
    O('rose', bloom * inn * 0.9)
    O('orbit', bloom * inn, (t * 0.09) % 1)
    O('shell', bump(0.6, 1, 1.45, 1.75, p) * 0.75)
    O('beams', bump(0.7, 1, 1.4, 1.6, p), (t * 0.45) % 1.3)
    O('streak', bump(1.5, 1.8, 2.05, 2.35, p) * 1.2)
    O('curve', bump(1.95, 2.25, 2.84, 3.05, p) + ss(12.8, 13.1, p), (t * 0.16) % 1.25)
    O('field', bump(3, 3.2, 3.85, 4.05, p))
    const dark = bump(7, 7.2, 7.85, 8, p) // disclosure: everything but the one path goes dark
    O('bell', bump(4.2, 4.6, 7.75, 8, p) * (1 - dark * 0.82), p > 4.9 && p < 6 ? up : -1)
    O('path', (bump(4.3, 4.6, 6.05, 6.25, p) + dark) * 0.95, p > 4.9 && p < 6 ? up : (t * 0.25) % 1.2)
    O('hall', bump(7.95, 8.15, 8.93, 9, p) * 2)
    O('net', bump(9.05, 9.25, 9.56, 9.75, p), (t * 0.22) % 1.2)
    pu.uIn.value = s.inn; pu.uDim.value = 1 - dark * 0.72

    const wet = bump(5.85, 6.2, 7.85, 8.2, p), pr = gl.getPixelRatio()
    v.set(0, FLOOR, -400).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix)
    bu.uWater.value = wet; bu.uHor.value = v.y * 0.5 + 0.5; bu.uDoor.value = bump(8.1, 8.6, 8.95, 9.05, p)
    bu.uC.value.set(0.5 + ox, 0.5 + oy); bu.uRes.value.set(w * pr, h * pr)
    s.flash = bump(8.9, 8.985, 9, 9.1, p)

    const hide = bump(6.1, 6.3, 7, 7.15, p) + bump(8.85, 8.95, 9.1, 9.2, p) + bump(9.5, 9.65, 11.36, 11.44, p)
    const lit = inn * Math.max(0, 1 - hide) * (1 - s.net)
    note.u.uOp.value = lit; note.o.position.set(...n3)
    spent.u.uOp.value = bump(6.55, 6.65, 7, 7.2, p) * (1 - s.net) * 0.9

    gl.clear(); gl.render(back, cam)
    if (wet > 0.01 || (p > 7.95 && p < 9)) gl.render(mirror, cam)
    gl.render(scene, cam)
    return lit
  }

  let last = performance.now(), slow = 0.016, since = 0, before = 0, was = dpr, capped = false, fine = 0, lifts = 2; const best = dpr
  function frame(now) {
    requestAnimationFrame(frame)
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw)
    last = now
    if (!s.on || document.hidden) return
    if (raw < 0.2) { // modest graphics: fewer pixels rather than fewer frames
      slow = slow * 0.97 + raw * 0.03
      if (++since > 90 && slow > 0.03 && !capped) {
        if (before && slow > before * 0.9) { dpr = was; capped = true; size() } // it did not help, so the frame rate is limited elsewhere, as in Low Power Mode
        else if (dpr > 0.9) { before = slow; was = dpr; dpr = Math.max(0.9, dpr * 0.82); since = 0; size() }
      }
      fine = slow < 0.019 && dpr < best && lifts ? fine + 1 : 0 // a passing hiccup: sharpen again, twice at most
      if (fine > 300) { dpr = Math.min(best, dpr / 0.82); fine = 0; before = 0; since = 0; lifts--; size() }
    }
    if (!still) s.t += dt
    s.inn = still ? 1 : Math.min(1, s.inn + dt / 2.2)
    const k = still ? 1 : 1 - Math.exp(-dt * 7), gap = s.want - s.p
    s.p = Math.abs(gap) > 1.5 ? s.want : s.p + gap * k
    s.net += (s.wantNet - s.net) * (1 - Math.exp(-dt * 9)); s.mx += (s.tx - s.mx) * k * 0.4; s.my += (s.ty - s.my) * k * 0.4
    const lit = draw(s.p)
    if (label) {
      v.set(...n3).project(cam)
      const x = (v.x * 0.5 + 0.5) * s.w, y = (-v.y * 0.5 + 0.5) * s.h
      const show = v.z < 1 && lit > 0.5 && s.p > 1.95 && s.p < 8.8 && x > 0 && x < s.w - 150 && y > 90 && y < s.h - 120 && (s.wide || y < api.textTop + 8)
      label.style.opacity = show ? 1 : 0; label.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`
    }
    api.onframe?.(s)
  }
  addEventListener('resize', size)
  if (!still && matchMedia('(hover:hover)').matches) addEventListener('pointermove', (e) => { s.tx = e.clientX / innerWidth - 0.5; s.ty = 0.5 - e.clientY / innerHeight }, { passive: true })

  const api = {
    state: s, onframe: null, textTop: Infinity,
    set p(x) { s.want = x }, set net(x) { s.wantNet = x ? 1 : 0 }, set on(x) { s.on = x },
    /** One moment of the film as a picture. */
    photo(p, w, h) {
      const keep = { ...s }, out = document.createElement('canvas')
      out.width = w; out.height = h
      gl.setPixelRatio(1); gl.setSize(w, h, false); Object.assign(s, { inn: 1, net: 0, mx: 0, my: 0 })
      draw(p, w, h, true); out.getContext('2d').drawImage(canvas, 0, 0)
      Object.assign(s, keep); size(); draw(s.p)
      return out
    }
  }
  size(); requestAnimationFrame(frame)
  return api
}
