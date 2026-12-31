import { Radio, hasRadio, stations } from './radio.js'
import './radio.css'

// Hovering previews a station. Only a selection starts playback.
const dial = [...stations, { id: 'off', name: 'Radio off', label: 'Off', off: true, color: '#ced5db' }]
const angle = 360 / dial.length
// Station marks stay upright as the number of presets changes.
const marks = {
  kjr: 'M12 12a10 10 0 0 1 20 0 M2 13q5 -4 10 0t10 0t10 0t10 0 M2 20q5 -4 10 0t10 0t10 0t10 0',
  manse: 'M2 14h6l4 -8 5 15 7 -19 -1 10h6l3 -6 4 8h6',
  syke: 'M4 10v4 M10 6v12 M16 9v6 M22 2v20 M28 7v10 M34 5v14 M40 10v4',
  lava: 'M22 22 9 10C3 1 17 -1 22 7 27 -1 41 1 35 10Z M3 6l-2 -2 M5 13H1 M41 6l2 -2 M39 13h4',
  aamu: 'M8 9h23v2q0 10 -11 10h-1Q8 21 8 11Z M31 10h3a3 3 0 0 1 0 6h-4 M5 22h31 M15 5l1 -3 M22 5l1 -3',
  kaiku: 'M4 20 16 4l12 16 M21 10l5 -7 14 17 M11 20l5 -7 5 7 M32 4a3 3 0 1 1 6 0 3 3 0 1 1 -6 0',
  off: 'M22 2v10 M16 5a9 9 0 1 0 12 0'
}

export function initRadio(S, input, sound) {
  const hud = document.createElement('button')
  hud.id = 'radio-hud'
  hud.hidden = true
  hud.setAttribute('aria-live', 'polite')
  hud.innerHTML = '<i aria-hidden="true"><b></b><b></b><b></b><b></b></i><span><strong></strong><small></small></span>'
  document.querySelector('#hud').append(hud)
  const menu = document.createElement('div')
  menu.id = 'tuner'
  menu.hidden = true
  menu.setAttribute('role', 'group')
  menu.setAttribute('aria-label', 'Vehicle radio')
  menu.innerHTML = `
    <div class="dial">
      <div class="sectors"></div>
      <div class="hub">
        <small class="band"></small>
        <strong aria-live="polite"></strong>
        <span class="format"></span>
        <span class="genre"></span>
        <button class="choose"></button>
        <div class="level">
          <button aria-label="Lower radio volume">−</button>
          <span><small>VOLUME</small><output></output></span>
          <button aria-label="Raise radio volume">+</button>
        </div>
      </div>
    </div>
    <div class="radio-keys"></div>
    <button class="close" aria-label="Close radio">×</button>`
  document.body.append(menu)
  const $ = (sel) => menu.querySelector(sel)
  const receiver = new Radio(sound, refresh)
  let selected = 0,
    hideTimer,
    locked = false,
    lastWheel = -Infinity,
    nextPreview = 0
  const touch = () => input.touch && !input.pad
  const ready = () => S.play && !S.settingsOpen && hasRadio(S) && !document.hidden && !S.photo?.on
  const help = document.querySelector('#help')
  const available = () => ready() && !S.map?.on && !S.transport?.open && !help?.classList.contains('on')
  $('.sectors').style.setProperty('--step', angle + 'deg')
  const buttons = dial.map((station, i) => {
    const b = document.createElement('button')
    b.style.setProperty('--a', (i + 1) * angle - 180 + 'deg')
    b.style.setProperty('--accent', station.color)
    b.setAttribute('aria-label', station.off ? station.name : station.name + ', ' + station.fm + ' FM')
    b.innerHTML = `<span><svg aria-hidden="true" viewBox="0 0 44 24"><path d="${marks[station.id]}"/></svg>
      ${station.label}${station.off ? '' : '<small>' + station.fm + '</small>'}</span>`
    b.onpointermove = (e) => {
      if (e.pointerType === 'mouse' && i !== selected) select(i)
    }
    b.onfocus = () => select(i)
    b.onclick = () => {
      if (!available()) return
      close(true)
      if (station.off) receiver.off()
      else receiver.tune(i)
    }
    $('.sectors').append(b)
    return b
  })

  const canSkip = () => receiver.playing && receiver.index === selected && receiver.station.tracks.length > 1
  function preview() {
    const station = dial[selected]
    const song = station.off
      ? null
      : receiver.on && receiver.index === selected
        ? receiver.track
        : receiver.programme(selected).track
    $('.format').textContent = song?.title || 'Stop the vehicle radio'
    $('.genre').textContent = song ? song.genre + (station.tracks.length === 1 ? ' · Loop' : '') : ''
    nextPreview = performance.now() + 1000
  }
  function select(index) {
    selected = (index + dial.length) % dial.length
    const station = dial[selected]
    const current = receiver.on && receiver.index === selected
    for (const [i, b] of buttons.entries()) {
      b.classList.toggle('selected', i === selected)
      b.classList.toggle('playing', receiver.playing && i === receiver.index)
    }
    menu.style.setProperty('--accent', station.color)
    const band = station.off ? 'POWER' : station.fm + ' FM'
    $('.band').textContent = current && !receiver.playing ? receiver.state.toUpperCase() : band
    $('.hub strong').textContent = station.name
    preview()
    $('.choose').textContent =
      current && receiver.failed
        ? 'Retry'
        : station.off
          ? 'Turn off'
          : canSkip()
            ? 'Next song'
            : current
              ? 'Keep station'
              : 'Tune in'
    $('output').textContent = receiver.volume + '%'
  }
  function notice(title, hint) {
    clearTimeout(hideTimer)
    hud.hidden = !available() || !menu.hidden
    hud.querySelector('strong').textContent = title
    hud.querySelector('small').textContent = hint
    hud.style.setProperty('--accent', receiver.station.color)
    hud.classList.toggle('playing', receiver.playing && receiver.volume > 0)
    if (!['tuning', 'buffering'].includes(receiver.state))
      hideTimer = setTimeout(() => {
        hud.hidden = true
      }, 4300)
  }
  function refresh() {
    if (!available()) {
      hud.hidden = true
      return
    }
    if (!menu.hidden) {
      select(selected)
      return
    }
    const key = input.pad ? 'L3' : touch() ? 'Tap Radio' : 'Q'
    const status = {
      off: touch() ? 'Tap Radio to tune' : input.pad ? 'L3  Stations' : 'Q  Stations   ·   Scroll to tune',
      tuning: 'Tuning…',
      buffering: 'Buffering…',
      blocked: touch() ? 'Tap to play' : 'Click or press X to play',
      unavailable: touch() || input.pad ? 'Unavailable · ' + key + ' to retry' : 'Unavailable · X to retry',
      playing: receiver.track?.title + (touch() ? '' : '   ·   ' + receiver.track?.genre)
    }
    const { fm, label, name } = receiver.station
    notice(receiver.on ? fm + '   ' + (touch() ? label : name) : 'Radio off', status[receiver.state])
  }
  function open() {
    if (!available()) return
    locked = !!document.pointerLockElement
    if (locked) document.exitPointerLock()
    hud.hidden = true
    menu.hidden = false
    $('.radio-keys').textContent = input.pad
      ? 'D-pad  ← →  station    ↑ ↓  volume    ' + (input.pad === '△' ? '✕' : 'A') + '  choose    L3  close'
      : touch()
        ? 'Tap a station to listen'
        : 'Scroll to select    ·    Enter to choose    ·    X for power    ·    Q to close'
    select(receiver.index)
  }
  function close(relock = false) {
    if (menu.hidden) return
    menu.hidden = true
    if (relock && locked && !input.pad && !input.touch)
      document
        .querySelector('#c')
        .requestPointerLock?.()
        ?.catch?.(() => {})
  }
  function volume(direction) {
    receiver.adjust(direction * 5)
    if (menu.hidden) notice('Radio volume  ' + receiver.volume + '%', receiver.on ? receiver.station.name : 'Radio off')
  }
  function step(direction) {
    if (menu.hidden) receiver.next(direction)
    else select(selected + direction)
  }
  function press(c) {
    if (!available()) return false
    receiver.setActive(true)
    if (c === 'KeyQ') menu.hidden ? open() : close(true)
    else if (c === 'KeyX') {
      close(true)
      if (receiver.on && !receiver.failed) receiver.off()
      else receiver.tune(receiver.index)
    } else if (c === 'Comma' || c === 'Period') step(c === 'Comma' ? -1 : 1)
    else if (c === 'NumpadAdd' || c === 'NumpadSubtract') volume(c === 'NumpadAdd' ? 1 : -1)
    else if (!menu.hidden && (c === 'Enter' || c === 'NumpadEnter')) $('.choose').click()
    else if (!menu.hidden && c === 'Escape') close(true)
    else return false
    return true
  }
  function wheel(e) {
    if (!available() || e.ctrlKey || e.metaKey || !e.deltaY || document.querySelector('#credits[open]')) return false
    // Treat a trackpad flick and its inertial tail as one notch.
    const now = performance.now()
    if (now - lastWheel > 140) press(e.deltaY > 0 ? 'Period' : 'Comma')
    lastWheel = now
    return true
  }
  function update() {
    const active = ready(),
      entering = active && !receiver.active
    if (!available()) {
      close()
      if (!hud.hidden) hud.hidden = true
    }
    receiver.setActive(active)
    if (!menu.hidden && performance.now() >= nextPreview) preview()
    if (entering && !receiver.on && !touch()) refresh()
  }
  hud.onclick = () => (receiver.failed ? press('KeyX') : open())
  $('.close').onclick = () => close(true)
  menu.onclick = (e) => {
    if (e.target === menu) close(true)
  }
  $('.choose').onclick = () => (canSkip() ? receiver.nextSong() : buttons[selected].click())
  $('.level button:first-child').onclick = () => volume(-1)
  $('.level button:last-child').onclick = () => volume(1)
  document.addEventListener('visibilitychange', update)
  addEventListener('pagehide', () => receiver.setActive(false))
  return {
    update,
    press,
    wheel,
    get open() {
      return !menu.hidden
    }
  }
}
