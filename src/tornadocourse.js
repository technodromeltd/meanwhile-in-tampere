import { Vector3, CatmullRomCurve3 } from 'three'
// The course of Tornado in Särkänniemi. Where the laser scan of the city and the aerial photograph of 2025 show the track, it follows them (station, lift, first turn, loop, cobra roll,
// the curve through the loop, the turn at the car park); under the terrace nothing can be seen, there the line is a guess. Points are the middle between the rails; the train hangs below.
const { sin, cos, PI, hypot, min, max, floor, ceil, exp } = Math, rad = PI / 180
export const G = 9.81, STEP = 0.5, CARS = 10, GAP = 1.76, HANG = 2.72 // the riders' feet are so far below the rails
export const ST = { x: -886.2, y: 101.75, z: -745, dx: -0.778, dz: 0.628 } // middle of the station and its direction
const line = (a, b, n, out) => { for (let i = 0; i <= n; i++) out.push([0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * i) / n)) }, sm = (t) => t * t * (3 - 2 * t)
const lift = [[-953.2, 104.6, -722.3], [-1003.6, 129.4, -747.8]]
function points() {
  const P = [], st = (d) => [ST.x + ST.dx * d, ST.y, ST.z + ST.dz * d], q = (...a) => P.push(...a)
  line(st(-9), st(13), 5, P); q([-903.2, 101.65, -731.6], [-910, 101.3, -726], [-917, 100.6, -720.8], [-924.5, 100.2, -716], [-932, 100.45, -713.2], [-939.2, 101.4, -713.6], [-946, 103, -717.4])
  line(...lift, 8, P); q([-1007.3, 130.5, -749.9])
  const c = [-1008.2, -758.2]; for (let i = 0; i <= 6; i++) { const t = i / 6, f = (-153 + 153 * t) * rad; q([c[0] + 7 * sin(f), 130.9 - 1.1 * t * t, c[1] - 7 * cos(f)]) }
  q([-1002.6, 128.2, -765.3], [-997.3, 124.2, -765.7], [-991.6, 118, -766.2], [-985.6, 111.6, -766.7], [-979.6, 107.5, -767], [-974.3, 105.8, -767])
  const loop = (x, y, z, dz, rt, rb, to, f = (a) => a) => { let X = x, Y = y; const n = 180; for (let i = 0; i <= n * to; i++) { const a = (i / n) * 2 * PI; if (i % 12 === 0) q(f([X, Y, z + dz * sm(i / n)])); const r = rt + (rb - rt) * ((1 + cos(a + PI / n)) / 2) ** 2, s = (r * 2 * PI) / n; X += cos(a + PI / n) * s; Y += sin(a + PI / n) * s } }
  loop(-970, 105.5, -767, 4, 5, 17.6, 1)
  q([-944, 104.7, -762.7], [-937, 104.05, -762.4], [-929, 103.9, -762.3], [-924.5, 104.05, -762.4])
  // cobra roll: half a loop up, over the side and back the other way
  const H = []; { let X = -920.5, Y = 104.4; const n = 180; for (let i = 0; i <= 90; i++) { const a = (i / n) * 2 * PI; if (i % 10 === 0) H.push([X, Y, -762.6 - 1.6 * sm(i / 90)]); const m = a + PI / n, r = 4.3 + 10 * ((1 + cos(m)) / 2) ** 2, s = (r * 2 * PI) / n; X += cos(m) * s; Y += sin(m) * s } }
  H.push([-917, 118.75, -765.2], [-920.3, 117.1, -767], [-922.5, 115.4, -769.6]); q(...H, [-923.2, 114.7, -772.7]); for (const [x, y, z] of H.reverse()) q([x, y - 1.6 * (1 - sm(min(1, max(0, (y - 104) / 10)))), -1545.4 - z])
  q([-929, 102.6, -782.8], [-937, 102.9, -782.3], [-944.5, 104.8, -780.4], [-951.2, 108.2, -776.6], [-956.4, 112, -771], [-959.3, 114.6, -764.4], [-959.4, 115, -757.2], [-956.4, 113.6, -750.4], [-951, 111, -743.6], [-944.4, 108.2, -737], [-938, 106.1, -730.4], [-932, 105.2, -723], [-927.2, 104.9, -715.5], [-923, 104.6, -707.8], [-918.3, 103.7, -700], [-913.3, 102.5, -693])
  { const c = [-917, -685.6]; for (let i = 0; i <= 7; i++) { const t = i / 7, f = (58 + 245 * t) * rad; q([c[0] + 6.6 * sin(f), 102 + 5.2 * sm(t) * t, c[1] - 6.6 * cos(f)]) } }
  q([-918.4, 108.3, -697.6], [-912.4, 108.5, -702.6], [-905, 108, -705.8], [-898, 106.6, -708.6], [-892, 104.8, -713], [-887, 103.3, -718.6], [-881.6, 102.7, -723.8], [-875.4, 102.8, -728.6], [-869.8, 103.5, -734.4], [-866.4, 104, -741.6])
  { const c = [-871.9, -748.6]; for (let i = 0; i < 6; i++) { const t = i / 6, f = (-90 - 129 * t) * rad, dx = cos(f), dz = sin(f); q([c[0] - 6 * dz, 103.7 - 1.9 * sm(t), c[1] + 6 * dx]) } }
  return P
}
export function course() {
  const C = new CatmullRomCurve3(points().map((p) => new Vector3(...p)), true, 'centripetal'); C.arcLengthDivisions = 6000
  let n = floor(C.getLength() / STEP), P = C.getSpacedPoints(n).slice(0, n)
  for (let k = 0; k < 14; k++) P = P.map((p, i) => new Vector3().addScaledVector(P[(i + n - 1) % n], 0.25).addScaledVector(p, 0.5).addScaledVector(P[(i + 1) % n], 0.25)) // the smooth line of bent tubes
  let L = 0; const at = [0]; for (let i = 0; i < n; i++) at.push((L += P[i].distanceTo(P[(i + 1) % n]))); const N = floor(L / STEP), ds = L / N, Q = []; for (let i = 0, j = 0; i < N; i++) { const s = i * ds; while (at[j + 1] < s) j++; Q.push(P[j].clone().lerp(P[(j + 1) % n], (s - at[j]) / (at[j + 1] - at[j]))) } P = Q; n = N
  // s = 0 is the middle of the station
  { let b = 0, d = 1e9; P.forEach((p, i) => { const e = hypot(p.x - ST.x, p.z - ST.z); if (e < d) { d = e; b = i } }); P = P.slice(b).concat(P.slice(0, b)) }
  const T = P.map((_, i) => P[(i + 1) % n].clone().sub(P[(i + n - 1) % n]).normalize()), c = { P, T, n, ds, L }, near = (x, y, z) => { let b = 0, d = 1e9; P.forEach((p, i) => { const e = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2; if (e < d) { d = e; b = i } }); return b * ds }
  Object.assign(c, { near, lift0: near(-951, 103.9, -721), lift1: near(-1010, 130.9, -752.5), brake: near(-867, 104, -741), under: [[near(-911, 101.2, -725.2), near(-945.2, 102.8, -716.9)], [near(-937.4, 105.9, -729.7), near(-924.6, 104.7, -710.8)]], shed: [near(-951, 105.4, -763), near(-917, 105, -762.7)] })
  // one ride of a train gives the speed at every point, and speed and curve give the bank: the push of the ride always goes along the rider's back
  const v = (c.V = new Float32Array(n).fill(3)), r = { s: 0, v: 0, st: 'go' }; let last = -1, t = 0; c.log = []; while (r.s < L - 0.01 && t < 400) { step(c, r, 1 / 120); t += 1 / 120; const i = min(n - 1, floor(r.s / ds)); if (i !== last) { for (let k = last + 1; k <= i; k++) v[k] = r.v; last = i } } c.time = t
  const F = P.map((_, i) => { const k = T[(i + 1) % n].clone().sub(T[(i + n - 1) % n]).multiplyScalar((v[i] * v[i]) / (2 * ds)); k.y += G; return k }), W = []; for (let k = -18; k <= 18; k++) W.push(exp(-(k * k) / 90))
  c.F = F; c.U = P.map((_, i) => { const u = new Vector3(); for (let k = -18; k <= 18; k++) u.addScaledVector(F[(i + k + n) % n], W[k + 18]); return u.addScaledVector(T[i], -u.dot(T[i])).normalize() })
  for (let q = 0; q < 10; q++) c.U = c.U.map((u, i) => { const w = new Vector3().addScaledVector(c.U[(i + n - 2) % n], 0.25).addScaledVector(u, 0.5).addScaledVector(c.U[(i + 2) % n], 0.25); return w.addScaledVector(T[i], -w.dot(T[i])).normalize() })
  c.R = P.map((_, i) => new Vector3().crossVectors(T[i], c.U[i]).normalize()); return c
}
// the train as one body on ten points of the track. st: 'go' under way, anything else: it stands
export function step(c, r, dt) {
  const { T, n, ds, L } = c, half = ((CARS - 1) * GAP) / 2; let a = 0; for (let k = 0; k < CARS; k++) { const s = (((r.s + half - k * GAP) % L) + L) % L; a -= T[floor(s / ds) % n].y } a = (a * G) / CARS - 0.08 - 0.0007 * r.v * r.v
  const go = r.s < c.lift0 - half ? 4 : r.s < c.lift1 - 3 ? 3.1 : 0; if (go) { r.v += min(1.4 * dt, max(-3 * dt, go - r.v)); r.chain = r.s > c.lift0 - half } else { r.chain = false; r.v = max(1, r.v + a * dt); { const u = c.under[1]; if (r.s > u[0] - 2 && r.s < u[1] + 3 && r.v > 12.4) r.v -= 4 * dt } /* trim brake under the square */ if (r.s > c.brake) { const left = L - r.s, w = max(0.25, Math.sqrt(2 * 1.15 * max(0, left - 0.4))); if (r.v > w) r.v = max(w, r.v - 6.5 * dt); else if (r.v < 1.6 && left > 2) r.v = 1.6 } }
  r.s += r.v * dt; r.a = a
}
// place and frame of a point s metres along: position and the three axes
export function at(c, s, o) { const f = ((((s % c.L) + c.L) % c.L) / c.ds), i = floor(f) % c.n, j = (i + 1) % c.n, k = f - floor(f); o.p.copy(c.P[i]).lerp(c.P[j], k); o.t.copy(c.T[i]).lerp(c.T[j], k).normalize(); o.u.copy(c.U[i]).lerp(c.U[j], k); o.u.addScaledVector(o.t, -o.u.dot(o.t)).normalize(); o.r.crossVectors(o.t, o.u); return o }
