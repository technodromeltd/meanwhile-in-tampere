// Saved preferences are separate from the effective budgets. Auto follows the device even if it changes.
export const GRAPHICS = 'tre-graphics'
export const PRESETS = ['auto', 'low', 'medium', 'high', 'ultra']
export const RANGES = ['standard', 'extended', 'cinematic']
export const SCALES = ['adaptive', '100', '75', '50']

export function preferences(query, saved, legacy) {
  // A test link starts from its named preset, even if this browser has custom overrides.
  const explicit = PRESETS.includes(query.get('q'))
  const preset = explicit
    ? query.get('q')
    : PRESETS.includes(saved?.preset)
      ? saved.preset
      : legacy === '1'
        ? 'low'
        : 'auto'
  const choice = (key, values, fallback) => {
    const v = query.get(key) ?? (explicit ? null : saved?.[key])
    return values.includes(v) ? v : fallback
  }
  return {
    preset,
    distance: choice('distance', RANGES, 'preset'),
    scale: choice('scale', SCALES, 'adaptive')
  }
}

export function saveGraphics(url, settings, write) {
  const saved = write(GRAPHICS, JSON.stringify(settings))
  for (const [k, v] of [
    ['q', settings.preset],
    ['distance', settings.distance],
    ['scale', settings.scale]
  ]) {
    url.searchParams.delete(k)
    if (!saved) url.searchParams.set(k, v)
  }
  return url
}

// pr starts adaptive rendering, prMin and prMax limit it. Fixed scales use the game's output size.
export function profile({ preset, distance, scale }, touch, dpr) {
  const level = preset === 'auto' ? (touch ? 'low' : 'high') : preset
  const low = level === 'low',
    medium = level === 'medium',
    ultra = level === 'ultra'
  const range = low
    ? 'short'
    : distance !== 'preset'
      ? distance
      : ultra
        ? 'cinematic'
        : medium
          ? 'standard'
          : 'extended'
  const adaptive = scale === 'adaptive'
  return {
    level,
    range,
    low,
    adaptive,
    pr: adaptive ? (ultra ? 2 : low || medium ? 1.25 : 1.5) : (Math.min(2, dpr) * Number(scale)) / 100,
    prMin: low || medium ? 0.7 : dpr > 1.4 ? 1 : 0.75,
    prMax: medium ? 1.5 : 2,
    mpix: low ? 1.6 : medium ? 3 : ultra ? 8.3 : 5,
    fps: low || medium ? 60 : 0,
    shadow: low || medium ? 2048 : 4096,
    ao: !low,
    aoMode: medium ? 'Performance' : ultra ? 'Ultra' : 'Medium',
    smaa: !low,
    cars: low ? 70 : medium ? 110 : 170,
    people: low ? 60 : medium ? 100 : 170,
    hi: !low && !medium
  }
}
