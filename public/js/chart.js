import { icon } from './icons.js'
import { cellAt, clamp, fitView, layout, pan, render, zoomAt } from './plot.js'

const el = id => document.getElementById(id)
const canvas = el('plot'), panel = el('matrix')
const tooltip = el('tooltip'), cursor = el('cursor')

export class Chart {
  constructor(options, view) {
    this.options = options
    this.view = view
    this.pointers = new Map()
    this.wireControls()
    new ResizeObserver(() => this.update()).observe(el('viewport'))
  }

  setRun(run, view = fitView()) {
    this.worker?.terminate()
    this.finishPng?.(null)
    this.finishPng = null
    this.worker = null
    this.busy = false
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height)
    this.run = run
    this.view = view
    if (typeof OffscreenCanvas !== 'undefined') {
      const worker = this.worker = new Worker(new URL('./plot-worker.js', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }) => {
        if (this.worker !== worker) return
        if (data.png) {
          this.finishPng?.(data.png)
          this.finishPng = null
        } else {
          this.busy = false
          canvas.width = data.bitmap.width
          canvas.height = data.bitmap.height
          canvas.getContext('2d').drawImage(data.bitmap, 0, 0)
          data.bitmap.close()
          if (this.pendingFrame) this.schedule()
          else this.drawn()
        }
      }
      worker.onerror = () => {
        if (this.worker !== worker) return
        worker.terminate()
        this.worker = null
        this.busy = false
        this.finishPng?.(null)
        this.finishPng = null
        this.update()
      }
    }
    this.append(run.values, run.sizes)
  }

  append(values, sizes) {
    this.worker?.postMessage({ values, sizes })
    this.update()
  }

  schedule() {
    if (this.scheduled || this.busy) return
    this.scheduled = requestAnimationFrame(() => {
      this.scheduled = 0
      const frame = this.pendingFrame
      this.pendingFrame = null
      if (!frame) return
      if (this.worker) {
        this.busy = true
        this.worker.postMessage(frame)
      } else {
        canvas.width = Math.ceil(frame.g.width * frame.scale)
        canvas.height = Math.ceil(frame.g.height * frame.scale)
        render(canvas, frame, this.run.values, this.run.sizes)
        this.drawn()
      }
    })
  }

  drawn() {
    canvas.setAttribute('aria-busy', 'false')
    canvas.setAttribute('aria-label', 'Bit matrix, ' + el('dimensions').textContent +
      '. Use arrows to inspect bits, plus and minus to zoom, and F to fit.')
  }

  update() {
    this.clear()
    const { values, sizes, stats } = this.run
    const width = canvas.clientWidth, height = canvas.clientHeight
    const rows = sizes[stats.peakIndex]
    this.g = layout(width, height, values.length, rows, this.options, this.view)
    if (stats.reason !== 'running') Object.assign(this.view, { x: this.g.x, y: this.g.y })
    this.pendingFrame = { g: this.g, options: this.options, scale: Math.min(devicePixelRatio, 3), cycle: stats.cycle }
    canvas.setAttribute('aria-busy', 'true')
    this.schedule()
    el('zoom-percent').textContent = Math.round(this.view.zoom * 100) + '%'
    el('zoom-out').disabled = this.view.zoom <= .25
    el('zoom-in').disabled = this.view.zoom >= this.g.maxZoom
    el('even-label').textContent = this.options.parity ? 'Even' : 'Set bit'
    el('odd-label').hidden = !this.options.parity
    el('cycle-label').hidden = !stats.cycle || !this.options.highlight
    el('dimensions').textContent = values.length + (values.length === 1 ? ' column × ' : ' columns × ') + rows + (rows === 1 ? ' bit' : ' bits')
  }

  png() {
    // Always include the entire sequence, even if the user has zoomed in.
    const width = Math.max(1200, Math.min(1800, this.g.width))
    const height = Math.max(500, Math.min(1300, width * this.g.rows / this.g.cols * 100 / this.options.spacing + 80))
    const g = layout(width, height, this.g.cols, this.g.rows, this.options, fitView(), 180)
    const frame = { g, scale: 3, options: this.options, cycle: this.run.stats.cycle, png: true }
    return new Promise(resolve => {
      if (this.worker) {
        this.finishPng = resolve
        this.worker.postMessage(frame)
      } else {
        const target = document.createElement('canvas')
        target.width = width * 3
        target.height = Math.ceil(height * 3)
        render(target, frame, this.run.values, this.run.sizes)
        target.toBlob(resolve)
      }
    })
  }

  clear() {
    this.selected = null
    this.pinned = false
    cursor.hidden = tooltip.hidden = true
    el('hint').textContent = matchMedia('(pointer: coarse)').matches ? 'Tap to inspect' : 'Hover to inspect'
  }

  inspect(cell, pin = false) {
    if (!cell) return this.clear()
    const { step, bit } = cell, g = this.g
    const x = g.x0 + step * g.dx, y = g.y0 - bit * g.dy
    const n = this.run.values[step]
    if (this.selected?.step !== step) {
      el('tip-step').textContent = 'Step ' + step
      el('tip-decimal').textContent = n.toString()
      el('tip-binary').textContent = n.toString(2)
      el('tip-length').textContent = this.run.sizes[step]
    }
    this.selected = cell
    this.pinned = pin
    el('tip-bit').textContent = bit + '  →  ' + ((n >> BigInt(bit)) & 1n)
    el('hint').textContent = pin ? 'Click to unpin' : 'Click to pin'
    if (matchMedia('(pointer: coarse)').matches) el('hint').textContent = 'Tap to unpin'
    cursor.hidden = tooltip.hidden = false
    Object.assign(cursor.style, {
      left: g.x1 + 'px', top: g.y1 + 'px', width: (g.x2 - g.x1) + 'px', height: (g.y2 - g.y1) + 'px'
    })
    for (const [name, value] of Object.entries({
      x: x - g.x1, y: y - g.y1, s: Math.max(2, Math.min(g.dx, g.dy)), d: Math.max(7, g.diameter + 5)
    })) cursor.style.setProperty('--' + name, value + 'px')
    tooltip.classList.toggle('pinned', pin)
    const w = tooltip.offsetWidth, h = tooltip.offsetHeight
    const tx = x + w + 24 > g.width ? x - w - 16 : x + 16
    tooltip.style.left = clamp(tx, 4, g.width - w - 4) + 'px'
    tooltip.style.top = clamp(y - h / 2, 4, g.height - h - 4) + 'px'
  }

  zoom(factor, x, y) {
    zoomAt(this.g, this.view, factor, x, y)
    this.update()
  }

  fit() {
    this.view = fitView()
    this.update()
  }

  wireControls() {
    el('fit').onclick = el('zoom-percent').onclick = () => this.fit()
    el('unpin').onclick = () => this.clear()
    el('zoom-in').onclick = () => this.zoom(1.25)
    el('zoom-out').onclick = () => this.zoom(.8)
    const fullscreenLabel = () => {
      const expanded = document.fullscreenElement || panel.classList.contains('expanded')
      const button = el('fullscreen')
      button.innerHTML = icon(expanded ? 'contract' : 'expand')
      button.title = expanded ? 'Exit full screen' : 'Full screen'
      button.setAttribute('aria-label', button.title)
    }
    el('fullscreen').onclick = async () => {
      if (document.fullscreenElement) return document.exitFullscreen()
      if (!panel.classList.contains('expanded') && panel.requestFullscreen) {
        try { return await panel.requestFullscreen() } catch { /* embedded browser */ }
      }
      panel.classList.toggle('expanded')
      fullscreenLabel()
    }
    document.addEventListener('fullscreenchange', fullscreenLabel)
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return
      this.clear()
      panel.classList.remove('expanded')
      fullscreenLabel()
    })
    canvas.onkeydown = e => {
      const key = e.key
      if (key === '+' || key === '=') this.zoom(1.25)
      else if (key === '-') this.zoom(.8)
      else if (key.toLowerCase() === 'f') this.fit()
      else if (key.startsWith('Arrow')) {
        const { step, bit } = this.selected || { step: this.g.from, bit: this.g.low }
        const i = clamp(step + (key === 'ArrowRight') - (key === 'ArrowLeft'), 0, this.g.cols - 1)
        const b = clamp(bit + (key === 'ArrowUp') - (key === 'ArrowDown'), 0, this.g.rows - 1)
        if (i <= this.g.from || i >= this.g.to || b <= this.g.low || b >= this.g.high) {
          if (i <= this.g.from || i >= this.g.to) this.view.x = (i + .5) / this.g.cols
          if (b <= this.g.low || b >= this.g.high) this.view.y = (b + .5) / this.g.rows
          this.update()
        }
        this.inspect({ step: i, bit: b }, true)
      } else return
      e.preventDefault()
    }
    canvas.addEventListener('wheel', e => {
      e.preventDefault()
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1)
      this.zoom(Math.exp(clamp(-delta * .002, -.55, .55)), e.offsetX, e.offsetY)
    }, { passive: false })
    canvas.ondblclick = e => {
      const pitch = Math.min(this.g.dx, this.g.dy)
      if (pitch < 10) this.zoom(16 / pitch, e.offsetX, e.offsetY)
      else this.fit()
    }
    canvas.onpointerdown = e => {
      if (e.button !== 0) return
      canvas.setPointerCapture(e.pointerId)
      this.pointers.set(e.pointerId, [e.offsetX, e.offsetY])
      this.moved = this.pointers.size > 1
    }
    canvas.onpointermove = e => {
      const previous = this.pointers.get(e.pointerId)
      const x = e.offsetX, y = e.offsetY
      if (!previous) {
        if (!this.pinned && e.pointerType !== 'touch') this.inspect(cellAt(this.g, x, y))
        return
      }
      const dx = x - previous[0], dy = y - previous[1]
      if (!this.moved && Math.hypot(dx, dy) < 3) return
      this.moved = true
      canvas.classList.add('moving')
      if (this.pointers.size === 2) {
        const [ox, oy] = [...this.pointers.values()].find(p => p !== previous)
        const prevDistance = Math.max(1, Math.hypot(ox - previous[0], oy - previous[1]))
        this.zoom(Math.hypot(ox - x, oy - y) / prevDistance, (ox + x) / 2, (oy + y) / 2)
      } else {
        pan(this.g, this.view, dx, dy)
        this.update()
      }
      this.pointers.set(e.pointerId, [x, y])
    }
    canvas.onpointerup = canvas.onpointercancel = e => {
      if (!this.pointers.delete(e.pointerId)) return
      if (!this.pointers.size) {
        canvas.classList.remove('moving')
        if (!this.moved && e.type === 'pointerup') {
          const hit = cellAt(this.g, e.offsetX, e.offsetY)
          if (this.pinned && hit?.step === this.selected.step && hit?.bit === this.selected.bit) this.clear()
          else this.inspect(hit, true)
        }
      }
    }
    canvas.onpointerleave = () => { if (!this.pinned) this.clear() }
  }
}
