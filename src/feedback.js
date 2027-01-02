import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { ShaderMaterial, Vector2, Vector3, WebGLRenderTarget } from 'three'
import { toLatLon } from './community/format.js'
import { viewLink } from './viewlink.js'
import './feedback.css'

const point = ({ x, y, z }) => ({ x, y, z, ...toLatLon(x, z) })

// Sample the frozen frame's depth, including shader-displaced and GPU-only geometry.
// Copy one float through an RGBA8 pixel so WebGL needs no float render-target extension.
function pick(renderer, depth, camera, u, v) {
  if (!depth) return null
  const previous = renderer.getRenderTarget()
  const rt = new WebGLRenderTarget(1, 1, { depthBuffer: false })
  const quad = new FullScreenQuad(
    new ShaderMaterial({
      uniforms: { zMap: { value: depth }, pin: { value: new Vector2(u, 1 - v) } },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `uniform highp sampler2D zMap;
      uniform vec2 pin;
      void main(){
        uint z=floatBitsToUint(texture2D(zMap,pin).r);
        gl_FragColor=vec4(uvec4(z,z>>8u,z>>16u,z>>24u)&255u)/255.;
      }`
    })
  )
  const pixel = new Uint8Array(4)
  try {
    renderer.setRenderTarget(rt)
    quad.render(renderer)
    renderer.readRenderTargetPixels(rt, 0, 0, 1, 1, pixel)
  } finally {
    renderer.setRenderTarget(previous)
    rt.dispose()
    quad.material.dispose()
  }
  const z = new DataView(pixel.buffer).getFloat32(0, true)
  if (!(z > 0 && z < 1)) return null
  const hit = new Vector3(2 * u - 1, 1 - 2 * v, 2 * z - 1)
    .applyMatrix4(camera.projectionMatrixInverse)
    .applyQuaternion(camera.quaternion)
  return hit.length() < 3000 ? point(hit.add(camera.position)) : null
}

export function initFeedback({ S, camera, depth, renderer, release, lock, toast }) {
  const dialog = document.createElement('dialog')
  dialog.id = 'feedback'
  dialog.translate = false
  dialog.setAttribute('aria-label', 'Report an issue')
  dialog.innerHTML = `
    <header><strong>Report an issue</strong><button type="button" disabled>Clear pin</button></header>
    <canvas title="Click to pin the problem"></canvas>
    <output></output>
    <input placeholder="What needs fixing? (optional)" aria-label="Note" maxlength="2000" autofocus>
    <footer><button type="button">Cancel · Esc</button><button type="button">Save locally · Enter</button></footer>`
  document.body.append(dialog)
  const canvas = dialog.querySelector('canvas'),
    ctx = canvas.getContext('2d'),
    note = dialog.querySelector('input'),
    status = dialog.querySelector('output'),
    [clear, cancel, save] = dialog.querySelectorAll('button')
  const original = document.createElement('canvas')
  let pending = false,
    locked = false,
    report,
    saving = false
  function draw(mark) {
    report.mark = mark
    clear.disabled = !mark
    ctx.drawImage(original, 0, 0)
    if (mark) {
      ctx.beginPath()
      ctx.arc(canvas.width * mark.u, canvas.height * mark.v, canvas.width * 0.025, 0, 2 * Math.PI)
      for (const [color, width] of [
        ['white', 0.008],
        ['#ec3042', 0.005]
      ]) {
        ctx.strokeStyle = color
        ctx.lineWidth = canvas.width * width
        ctx.stroke()
      }
    }
    const p = mark?.target || report.camera
    status.textContent =
      (mark?.target ? 'Estimated target' : mark ? 'Image pin only · Camera' : 'Click to pin · Camera') +
      ' · ' +
      p.lat.toFixed(6) +
      ', ' +
      p.lon.toFixed(6)
  }
  canvas.onclick = (e) => {
    if (saving) return
    const rect = canvas.getBoundingClientRect(),
      u = (e.clientX - rect.left) / rect.width,
      v = (e.clientY - rect.top) / rect.height
    let target = null
    try {
      target = pick(renderer, depth(), camera, u, v)
    } catch (err) {
      console.warn('Could not locate pin', err)
    }
    draw({ u, v, target })
  }
  clear.onclick = () => draw(null)
  function close() {
    dialog.close()
    original.width = canvas.width = 0
    report = null
    if (locked) lock()
  }
  cancel.onclick = close
  dialog.oncancel = (e) => {
    e.preventDefault()
    if (!saving) close()
  }
  save.onclick = async () => {
    if (saving) return
    saving = cancel.disabled = save.disabled = note.disabled = clear.disabled = true
    status.textContent = 'Saving…'
    try {
      const image = canvas.toDataURL('image/jpeg', 0.94).split(',')[1]
      const res = await fetch('/__feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...report, note: note.value.trim(), image })
      })
      if (res.status !== 201) throw new Error('HTTP ' + res.status)
      const id = await res.text()
      close()
      toast('Feedback saved', '.feedback/inbox/' + id, 3500)
    } catch (err) {
      status.textContent = 'Could not save locally (' + err.message + '). Try again.'
      clear.disabled = !report.mark
      note.disabled = false
      note.focus()
    } finally {
      saving = cancel.disabled = save.disabled = note.disabled = false
    }
  }
  addEventListener(
    'keydown',
    (e) => {
      if (dialog.open) {
        e.stopImmediatePropagation()
        if (e.key === 'Enter' && !e.isComposing && e.target.tagName !== 'BUTTON') {
          e.preventDefault()
          if (!e.repeat) save.click()
        }
      } else if (e.code === 'F8' && S.play && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (e.repeat || pending) return
        locked = !!document.pointerLockElement
        release()
        document.exitPointerLock?.()
        pending = true
      }
    },
    true
  )
  return {
    dialog,
    afterRender() {
      if (!pending) return
      pending = false
      const source = renderer.domElement
      canvas.width = original.width = source.width
      canvas.height = original.height = source.height
      original.getContext('2d').drawImage(source, 0, 0)
      const link = new URL(viewLink(location.href, S, camera))
      link.searchParams.set('auto', '1')
      link.searchParams.set('feedback', '1')
      report = { player: point(S.p), camera: point(camera.position), mode: S.mode, link: link.href }
      note.value = ''
      draw(null)
      dialog.showModal()
      note.focus()
    }
  }
}
