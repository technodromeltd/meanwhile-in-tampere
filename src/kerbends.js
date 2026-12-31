// The traced contour includes a margin beyond the visible square. A missing
// sample (null) or the end of the contour is not evidence that paving stops.
// Negative values mean no stone. Zero is a stone meeting the road at grade.
export function kerbEnds(points, paved) {
  const scale = new Float32Array(points.length).fill(1)
  for (const dir of [1, -1]) {
    let distance = Infinity
    for (let i = dir === 1 ? 0 : points.length - 1; i >= 0 && i < points.length; i += dir) {
      if (!paved[i]) {
        distance = paved[i] === false ? 0 : Infinity
        scale[i] = -1
        continue
      }
      if (distance >= 1.6) continue
      const p = points[i],
        prev = points[i - dir]
      if (paved[i - dir]) distance += Math.hypot(p[0] - prev[0], p[1] - prev[1])
      const t = Math.min(1, distance / 1.6)
      scale[i] = Math.min(scale[i], t * t * (3 - 2 * t))
    }
  }
  return scale
}

// Wheel lift is splatted up to 0.9 m along the tangent from each sample.
// Interpolate along the same segments as the stone instead of extending
// the full-height lift beyond the last point of a run.
export function kerbLift(points, scales, i, offset) {
  const dir = offset < 0 ? -1 : 1
  let d = Math.abs(offset)
  for (; ; i += dir) {
    const j = i + dir
    if (j < 0 || j >= points.length) return scales[i]
    if (scales[j] < 0) return 0
    const l = Math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1])
    if (d < l) return scales[i] + ((scales[j] - scales[i]) * d) / l
    d -= l
  }
}
