// Direction signs, road numbers, exits, gantries, names of districts and stops of an outer tile (worker, see signs.work.js; the lists come from tools/signs/roads.py)
const F = '600 % "Helvetica Neue",Arial,sans-serif',
  BLUE = '#0a4a9c',
  GREEN = '#00713c',
  WH = '#f6f7f6',
  R = 90 // pixels a metre
const ground = (s) => (s === 'g' ? GREEN : BLUE),
  font = (px) => F.replace('%', Math.round(px) + 'px')
const box = (g, x, y, w, h, r) => {
  g.beginPath()
  g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h)
}
// a board: ground, white line round it
const plate = (g, X, Y, c, k) => {
  g.fillStyle = c
  g.fillRect(-3, -3, X + 6, Y + 6)
  g.strokeStyle = WH
  g.lineWidth = 0.03 * k
  box(g, 0.05 * k, 0.05 * k, X - 0.1 * k, Y - 0.1 * k, 0.08 * k)
  g.stroke()
}
const shield = (g, n, x, y, h, k) => {
  const v = +n,
    w = h * (0.45 + 0.42 * n.length),
    [b, c, l] =
      v < 40
        ? ['#c4121e', '#fff', '#fff']
        : v < 100
          ? ['#ffd200', '#141414', '#141414']
          : v < 1000
            ? ['#f6f7f6', '#141414', '#141414']
            : [BLUE, '#fff', '#fff']
  g.fillStyle = b
  box(g, x, y - h / 2, w, h, h * 0.12)
  g.fill()
  g.strokeStyle = l
  g.lineWidth = Math.max(1, h * 0.07)
  box(g, x + h * 0.05, y - h * 0.45, w - h * 0.1, h * 0.9, h * 0.1)
  g.stroke()
  g.fillStyle = c
  g.font = font(h * 0.7)
  g.textAlign = 'center'
  g.fillText(n, x + w / 2, y + h * 0.05)
  return w
}
const LH = 0.27 // letters: height of the line of type in metres
const wide = (S, [n, t, c], h = LH) =>
  (S.width(t, F, 100) / 100) * h + (n ? h * (0.45 + 0.42 * n.length) + h * 0.3 : 0) + (c ? h * 0.5 : 0)
const line = (g, S, [n, t, c], x, y, k, h = LH) => {
  let u = x
  if (n) u += shield(g, n, u, y, h * k * 1.05, k) + h * 0.3 * k
  if (c) {
    const w = (S.width(t, F, 100) / 100) * h * k + h * k * 0.5
    g.fillStyle = WH
    box(g, u, y - h * k * 0.62, w, h * k * 1.24, h * k * 0.12)
    g.fill()
    g.fillStyle = '#14161a'
    u += h * k * 0.25
  } else g.fillStyle = WH
  g.font = font(h * k)
  g.textAlign = 'left'
  g.fillText(t, u, y + h * k * 0.05)
}
// arrows: a = 0 up, 90 right, -90 left
const arrow = (g, x, y, a, l, k) => {
  g.save()
  g.translate(x, y)
  g.rotate((a * Math.PI) / 180)
  g.strokeStyle = WH
  g.lineWidth = 0.085 * k
  g.lineCap = 'butt'
  g.lineJoin = 'miter'
  g.beginPath()
  g.moveTo(0, (l / 2) * k)
  g.lineTo(0, (-l / 2 + 0.05) * k)
  g.stroke()
  g.beginPath()
  g.moveTo(-0.13 * k, (-l / 2 + 0.17) * k)
  g.lineTo(0, (-l / 2 + 0.03) * k)
  g.lineTo(0.13 * k, (-l / 2 + 0.17) * k)
  g.stroke()
  g.restore()
}
const LIT = 0.2 // the film on the boards throws light back at night
export function roadsigns(K, S, J, y0) {
  const zinc = S.dot('#8b9094'),
    rear = S.dot('#7b8084')
  // a picture on posts at x, z; u to the right as one reads it. v0 height of the lower edge
  const board = (x, y, z, nx, nz, w, h, v0, q, two = w > 1.2, k = 1) => {
    const f = K.at(x, y, z, nx, nz),
      e = w / 2
    K.quad(k, f(-e, v0, 0.05), f(e, v0, 0.05), f(e, v0 + h, 0.05), f(-e, v0 + h, 0.05), q)
    K.quad(k, f(e, v0, 0.03), f(-e, v0, 0.03), f(-e, v0 + h, 0.03), f(e, v0 + h, 0.03), rear)
    for (const u of two ? [-w * 0.31, w * 0.31] : [0]) {
      const p = f(u, 0, -0.02)
      K.pole(k, p[0], p[2], y - 0.4, y + v0 + h - 0.06, 0.045, zinc, 5)
      K.solid.push([2, p[0], p[2], 0, 0, 0, 0.06, y - 0.5, y + v0 + h])
    }
  }
  for (const d of J.d || []) {
    const [kind, x, z, nx, nz, ya] = d,
      y = ya || y0(x, z)
    if (kind === 'b') {
      // the shape of the junction with the places at its arms
      const T = d[6],
        mx = (l) => l.reduce((m, r) => Math.max(m, wide(S, r)), 0),
        wl = mx(T.l),
        wr = mx(T.r),
        ws = mx(T.s),
        rh = 0.38,
        na = Math.max(T.l.length, T.r.length),
        ns = T.s.length,
        L = T.l.length ? wl + 0.78 : 0.5,
        Rr = T.r.length ? wr + 0.78 : 0.5,
        half = ws / 2 + 0.2,
        a = Math.max(L, ns ? half : 0),
        W = a + Math.max(Rr, ns ? half : 0),
        H = 0.2 + (ns ? ns * rh + 0.42 : 0.12) + Math.max(na * rh, 0.34) + 0.34,
        ay = 0.2 + (ns ? ns * rh + 0.42 : 0.12) + Math.max(na * rh, 0.34) / 2
      const q = S.pic(
        'b' + JSON.stringify(T),
        W * R,
        H * R,
        (g, m, X, Y) => {
          const k = X / W,
            s = a * k
          plate(g, X, Y, BLUE, k)
          g.strokeStyle = WH
          g.lineWidth = 0.11 * k
          g.beginPath()
          g.moveTo(s, Y - 0.12 * k)
          g.lineTo(s, (ns ? 0.2 + ns * rh + 0.14 : ay - 0.055) * k)
          g.stroke()
          if (ns) {
            g.lineWidth = 0.09 * k
            g.beginPath()
            g.moveTo(s - 0.13 * k, (0.2 + ns * rh + 0.24) * k)
            g.lineTo(s, (0.2 + ns * rh + 0.09) * k)
            g.lineTo(s + 0.13 * k, (0.2 + ns * rh + 0.24) * k)
            g.stroke()
          }
          for (const [l, e] of [
            [T.l, -1],
            [T.r, 1]
          ]) {
            if (!l.length) continue
            g.lineWidth = 0.11 * k
            g.beginPath()
            g.moveTo(s, ay * k)
            g.lineTo(s + e * 0.5 * k, ay * k)
            g.stroke()
            g.lineWidth = 0.09 * k
            g.beginPath()
            g.moveTo(s + e * 0.4 * k, (ay - 0.13) * k)
            g.lineTo(s + e * 0.55 * k, ay * k)
            g.lineTo(s + e * 0.4 * k, (ay + 0.13) * k)
            g.stroke()
            l.forEach((r, i) =>
              line(
                g,
                S,
                r,
                e > 0 ? s + 0.66 * k : s - (0.66 + wide(S, r)) * k,
                (ay + (i - (l.length - 1) / 2) * rh) * k,
                k
              )
            )
          }
          T.s.forEach((r, i) => line(g, S, r, s - (wide(S, r) / 2) * k, (0.2 + (i + 0.5) * rh) * k, k))
        },
        LIT
      )
      board(x, y, z, nx, nz, W, H, 1.75, q)
    } else if (kind === 'r') {
      // rows with an arrow
      const L = d[6],
        h = 0.2,
        rh = 0.32,
        W = Math.min(2.6, L.reduce((m, r) => Math.max(m, wide(S, r.slice(1), h)), 0) + 0.6),
        H = L.length * rh + 0.1
      const q = S.pic(
        'r' + JSON.stringify(L),
        W * R,
        H * R,
        (g, m, X, Y) => {
          const k = X / W
          plate(g, X, Y, BLUE, k)
          L.forEach((r, i) => {
            const v = (0.05 + (i + 0.5) * rh) * k
            if (i && r[0] !== L[i - 1][0]) {
              g.fillStyle = WH
              g.fillRect(0.06 * k, v - (rh / 2) * k - 0.01 * k, X - 0.12 * k, 0.02 * k)
            }
            if (r[0] === 'r') {
              line(g, S, r.slice(1), 0.14 * k, v, k, h)
              arrow(g, X - 0.24 * k, v, 90, 0.24, k * 0.95)
            } else {
              arrow(g, 0.25 * k, v, r[0] === 'l' ? -90 : 0, 0.24, k * 0.95)
              line(g, S, r.slice(1), 0.48 * k, v, k, h)
            }
          })
        },
        LIT
      )
      board(x, y, z, nx, nz, W, H, 2.05, q)
    } else if (kind === 'k') {
      // kilometres
      const L = d[6],
        h = 0.22,
        rh = 0.34,
        W = Math.max(1.7, L.reduce((m, r) => Math.max(m, (S.width(r[0], F, 100) / 100) * h), 0) + 0.85),
        H = L.length * rh + 0.12,
        q = S.pic(
          'km' + JSON.stringify(L),
          W * R,
          H * R,
          (g, m, X, Y) => {
            const k = X / W
            plate(g, X, Y, BLUE, k)
            g.fillStyle = WH
            g.font = font(h * k)
            L.forEach(([t, n], i) => {
              const v = (0.06 + (i + 0.54) * rh) * k
              g.textAlign = 'left'
              g.fillText(t, 0.16 * k, v)
              g.textAlign = 'right'
              g.fillText(String(n), X - 0.16 * k, v)
            })
          },
          LIT
        )
      board(x, y, z, nx, nz, W, H, 1.75, q)
    } else if (kind === 'n') {
      const L = d[6],
        w = Math.max(...L.map((n) => 0.38 * (0.45 + 0.42 * n.length))),
        H = L.length * 0.42,
        q = S.pic(
          'n' + L,
          w * 130,
          H * 130,
          (g, m, X, Y) => {
            g.fillStyle = '#8b9094'
            g.fillRect(-3, -3, X + 6, Y + 6)
            L.forEach((n, i) => {
              const h = Y / L.length
              const e = 0.38 * (0.45 + 0.42 * n.length)
              shield(g, n, (X - (e / w) * X) / 2, (i + 0.5) * h, h * 0.9, 1)
            })
          },
          LIT
        )
      board(x, y, z, nx, nz, w, H, 1.9, q, false, 2)
    } else if (kind === 'z') {
      const v = String(d[6]),
        q = S.pic(
          'z' + v,
          80,
          112,
          (g, m, X, Y) => {
            g.fillStyle = '#f6f6f3'
            g.fillRect(-3, -3, X + 6, Y + 6)
            g.strokeStyle = '#16181b'
            g.lineWidth = X * 0.02
            box(g, X * 0.04, Y * 0.03, X * 0.92, Y * 0.94, X * 0.07)
            g.stroke()
            g.fillStyle = '#ffd500'
            g.beginPath()
            g.arc(X / 2, Y * 0.38, X * 0.34, 0, 7)
            g.fill()
            g.strokeStyle = '#cf1420'
            g.lineWidth = X * 0.095
            g.beginPath()
            g.arc(X / 2, Y * 0.38, X * 0.37, 0, 7)
            g.stroke()
            g.fillStyle = '#14161a'
            g.textAlign = 'center'
            g.font = font(Y * 0.3)
            g.fillText(v, X / 2, Y * 0.395)
            g.font = font(Y * 0.135)
            g.fillText('ALUE', X / 2, Y * 0.76)
            g.fillText('ZON', X / 2, Y * 0.89)
          },
          LIT
        )
      board(x, y, z, nx, nz, 0.64, 0.9, 1.95, q, false, 2)
    } else if (kind === 'p' || kind === 'm') {
      const t = d[6],
        e = kind === 'm' ? 1.7 : 1,
        w = ((S.width(t, F, 100) / 100) * 0.3 + 0.34) * e,
        q = S.pic(
          kind + t,
          w * R,
          0.52 * e * R,
          (g, m, X, Y) => {
            plate(g, X, Y, BLUE, X / w)
            g.fillStyle = WH
            g.font = font((0.3 * e * X) / w)
            g.textAlign = 'center'
            g.fillText(t, X / 2, Y * 0.53)
          },
          LIT
        )
      board(x, y, z, nx, nz, w, 0.52 * e, 1.7, q, w > 1.1)
    } else if (kind === 'e' || kind === 'f') {
      const [, , , , , , sty, no, ex, text, side] = d,
        sm = kind === 'f',
        h = sm ? 0.24 : 0.36,
        rh = h * 1.42,
        W = Math.max(sm ? 1.3 : 2.4, ex.reduce((m, r) => Math.max(m, wide(S, r, h)), 0) + (sm ? 0.75 : 1.1)),
        top = no ? h * 1.35 : 0,
        H = top + ex.length * rh + (text ? h * 1.3 : 0) + 0.24
      const q = S.pic(
        JSON.stringify(d.slice(6)) + sm,
        W * R * 0.9,
        H * R * 0.9,
        (g, m, X, Y) => {
          const k = X / W
          plate(g, X, Y, ground(sty), k)
          if (no) {
            const e = h * (0.7 + 0.5 * no.length)
            g.fillStyle = WH
            box(g, 0.14 * k, 0.13 * k, (e + h * 0.5) * k, h * 1.05 * k, 0.05 * k)
            g.fill()
            g.fillStyle = '#14161a'
            g.font = font(h * 0.86 * k)
            g.textAlign = 'center'
            g.fillText(no, (0.14 + e / 2 + h * 0.25) * k, (0.13 + h * 0.56) * k)
          }
          ex.forEach((r, i) =>
            line(g, S, r, (side < 0 && !text ? 0.75 : 0.17) * k, (0.12 + top + (i + 0.5) * rh) * k, k, h)
          )
          if (text) {
            g.fillStyle = WH
            g.font = font(h * 0.8 * k)
            g.textAlign = 'left'
            g.fillText(text, 0.17 * k, Y - (0.1 + h * 0.6) * k)
          } else
            arrow(
              g,
              side < 0 ? 0.42 * k : X - 0.42 * k,
              (0.12 + top + (ex.length * rh) / 2) * k,
              side < 0 ? -42 : 42,
              0.62,
              k * (sm ? 0.8 : 1.15)
            )
        },
        LIT
      )
      board(x, y, z, nx, nz, W, H, sm ? 1.1 : 1.6, q)
    } else if (kind === 'g') {
      // over the road
      const [, , , , , , s0, s1, w, sty, no, ex, st, n] = d,
        f = K.at(x, y, z, nx, nz),
        top = 7.4,
        steel = S.dot('#9aa0a4')
      for (const s of [s0, s1]) {
        const p = f(s, 0),
          g = y0(p[0], p[2])
        K.box(
          1,
          K.at(p[0], Math.min(g, y), p[2], nx, nz),
          -0.17,
          0.17,
          -0.5,
          top + Math.max(0, y - g),
          -0.17,
          0.17,
          steel,
          steel
        )
        K.solid.push([3, p[0], p[2], Math.atan2(nx, nz), 0.18, 0.18, 0, Math.min(g, y) - 0.5, y + top])
      }
      for (const v of [5.95, 7.2]) K.box(1, f, s0, s1, v, v + 0.16, -0.24, -0.1, steel, steel)
      const nb = Math.round((s1 - s0) / 1.4)
      for (let i = 0; i < nb; i++) {
        const u = s0 + ((s1 - s0) * i) / nb,
          e = (s1 - s0) / nb,
          A = f(u, 6.05, -0.14),
          B = f(u, 6.18, -0.14),
          C = f(u + e, i % 2 ? 6.05 : 7.3, -0.14),
          D = f(u + e, i % 2 ? 6.18 : 7.2, -0.14)
        i % 2
          ? K.quad(1, f(u, 7.18, -0.14), f(u + e, 6.05, -0.14), f(u + e, 6.17, -0.14), f(u, 7.3, -0.14), steel)
          : K.quad(1, A, C, D, B, steel)
      }
      const pan = (u, rows, head, ar, wmax) => {
        const h = 0.36,
          rh = 0.52,
          W = Math.min(
            wmax,
            Math.max(2.6, rows.reduce((m, r) => Math.max(m, wide(S, r, h)), 0) + (ar === 'x' ? 1.1 : 0.4))
          ),
          H = Math.max(1.6, (head ? 0.5 : 0) + rows.length * rh + (ar === 'x' ? 0 : 0.62) + 0.24),
          q = S.pic(
            'g' + JSON.stringify([rows, head, ar, sty, W]),
            W * R * 0.9,
            H * R * 0.9,
            (g, m, X, Y) => {
              const k = X / W
              plate(g, X, Y, ground(sty), k)
              if (head) {
                g.fillStyle = WH
                box(g, 0.14 * k, 0.12 * k, (0.35 + 0.2 * head.length) * k, 0.4 * k, 0.05 * k)
                g.fill()
                g.fillStyle = '#14161a'
                g.font = font(0.32 * k)
                g.textAlign = 'center'
                g.fillText(head, (0.315 + 0.1 * head.length) * k, 0.33 * k)
              }
              g.save()
              const need = rows.reduce((m2, r) => Math.max(m2, wide(S, r, h)), 0),
                sc = Math.min(1, (W - (ar === 'x' ? 1.05 : 0.3)) / need)
              rows.forEach((r, i) => line(g, S, r, 0.17 * k, (0.12 + (head ? 0.5 : 0) + (i + 0.5) * rh) * k, k * sc, h))
              g.restore()
              if (ar === 'x') arrow(g, X - 0.45 * k, Y * 0.55, 42, 0.62, k * 1.2)
              else for (let i = 0; i < ar; i++) arrow(g, X * ((i + 0.5) / ar), Y - 0.4 * k, 0, 0.42, k * 1.1)
            },
            LIT
          ),
          v = 5.35
        K.box(1, f, u - W / 2, u + W / 2, v, v + H, -0.02, 0.08, q, rear)
        return W
      }
      const lane = Math.max(1, n || 2),
        wx = ex.length ? Math.min(3.8, s1 + w * 0.2) : 0
      if (ex.length) pan(Math.min(s1 - 1.7, w - 0.2), ex, no, 'x', 3.9)
      if (st.length) {
        const l = -w + 0.2,
          r = ex.length ? Math.min(s1 - 1.7, w - 0.2) - 2.1 : w - 0.2,
          m = Math.max(2.6, r - l)
        pan((l + r) / 2, st.slice(0, 2), '', Math.min(3, lane), Math.min(5.5, m))
      }
    }
  }
  // numbers of the houses on the wall towards the street
  K.one = 1
  for (const [x, z, a, t, h] of J.k || []) {
    const f = K.at(x, y0(x + Math.sin(a) * 0.6, z + Math.cos(a) * 0.6), z, Math.sin(a), Math.cos(a)),
      e = h > 2.5 ? 0.24 : 0.17,
      v = e * 0.7,
      q = S.pic(
        'k' + t,
        54,
        38,
        (g, m, X, Y) => {
          g.fillStyle = '#e9e7e0'
          g.fillRect(-3, -3, X + 6, Y + 6)
          g.fillStyle = '#15171a'
          g.font = '700 ' + Math.round(Y * 0.78) + 'px "Helvetica Neue",Arial,sans-serif'
          g.textAlign = 'center'
          g.fillText(t, X / 2, Y * 0.55, X * 0.88)
        },
        0.5
      )
    K.quad(2, f(-e, h - v, 0.05), f(e, h - v, 0.05), f(e, h + v, 0.05), f(-e, h + v, 0.05), q)
  }
  K.one = 0
  // the name of the stop under its sign, and on the edge of the shelter
  for (const [x, z, a, name, no, own, sx, sz, sa] of J.n || []) {
    const y = y0(x, z),
      nx = Math.sin(a),
      nz = Math.cos(a),
      q = S.pic(
        't' + name + no,
        150,
        56,
        (g, m, X, Y) => {
          g.fillStyle = '#ffffff'
          g.fillRect(-3, -3, X + 6, Y + 6)
          g.fillStyle = '#17325f'
          g.fillRect(-3, Y * 0.62, X + 6, Y)
          g.font = font(Y * 0.42)
          g.textAlign = 'center'
          g.fillStyle = '#14202f'
          g.fillText(name, X / 2, Y * 0.33, X * 0.92)
          g.fillStyle = '#fff'
          g.font = font(Y * 0.27)
          g.fillText('Nysse  ' + no, X / 2, Y * 0.82, X * 0.9)
        },
        0.15
      ),
      f = K.at(x, y, z, nx, nz)
    if (own) board(x, y, z, nx, nz, 0.66, 0.25, 2.1, q, false, 2)
    else {
      K.quad(2, f(-0.33, 1.72, 0.055), f(0.33, 1.72, 0.055), f(0.33, 1.97, 0.055), f(-0.33, 1.97, 0.055), q)
      K.quad(2, f(0.33, 1.72, -0.055), f(-0.33, 1.72, -0.055), f(-0.33, 1.97, -0.055), f(0.33, 1.97, -0.055), q)
    }
  }
}
