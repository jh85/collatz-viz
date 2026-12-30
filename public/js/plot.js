export const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

export const fitView = () => ({ zoom: 1, x: .5, y: .5 })

// x and y measure the position of the center of the viewport in the matrix.
// Bounds are in CSS pixels, independent of screen and export resolution.
export function layout(width, height, cols, rows, options, view, maxPitch = 60) {
  const small = width < 540 || height < 255
  const digits = String(rows - 1).length
  const left = options.axes ? (small ? 28 : 45) + 7 * digits : 12
  const right = width - (small ? 13 : 25)
  const top = small ? 10 : 20
  const bottom = height - (options.axes ? (small ? 36 : 55) : 12)
  const w = Math.max(1, right - left), h = Math.max(1, bottom - top)
  const ratio = options.spacing / 100
  const unit = Math.min(w / (cols * ratio), h / rows, maxPitch)
  const dy = unit * view.zoom, dx = dy * ratio
  const diameter = Math.min(dx, dy) * (options.size / 100)
  function center(value, extent, size) {
    const edge = Math.min(.5, extent / size / 2)
    return clamp(value, edge, 1 - edge)
  }
  const x = center(view.x, w, cols * dx)
  const y = center(view.y, h, rows * dy)
  const cx = left + w / 2, cy = top + h / 2
  const x0 = cx - (cols * x - .5) * dx
  const y0 = cy + (rows * y - .5) * dy
  const x1 = Math.max(left, x0 - dx / 2), x2 = Math.min(right, x0 + (cols - .5) * dx)
  const y1 = Math.max(top, y0 - (rows - .5) * dy), y2 = Math.min(bottom, y0 + dy / 2)
  return {
    width, height, cols, rows, small, dx, dy, diameter, x0, y0, x1, x2, y1, y2, cx, cy,
    x, y, maxZoom: Math.max(3, 140 / unit),
    from: Math.max(0, Math.ceil((left - x0) / dx - .5)),
    to: Math.min(cols - 1, Math.floor((right - x0) / dx + .5)),
    low: Math.max(0, Math.ceil((y0 - bottom) / dy - .5)),
    high: Math.min(rows - 1, Math.floor((y0 - top) / dy + .5))
  }
}

export function pan(g, view, deltaX, deltaY) {
  view.x = g.x - deltaX / (g.cols * g.dx)
  view.y = g.y + deltaY / (g.rows * g.dy)
}

export function zoomAt(g, view, factor, px = g.cx, py = g.cy) {
  const old = view.zoom
  view.zoom = clamp(old * factor, .25, g.maxZoom)
  const scale = old / view.zoom - 1
  pan(g, view, (px - g.cx) * scale, (py - g.cy) * scale)
}

export function cellAt(g, px, py) {
  if (px < g.x1 || px >= g.x2 || py <= g.y1 || py > g.y2) return null
  return { step: Math.round((px - g.x0) / g.dx), bit: Math.round((g.y0 - py) / g.dy) }
}

const colors = {
  dark: {
    bg: '#0c1118', grid: '#1e2935', ticks: '#98a6b9', label: '#b3bfce',
    even: '#49dfbf', odd: '#ffa364', cycle: '#b497ff'
  },
  light: {
    bg: '#ffffff', grid: '#e4e9f1', ticks: '#5d6c82', label: '#334154',
    even: '#048973', odd: '#d65a15', cycle: '#8451d2'
  }
}

function tickInterval(pixels, min) {
  const target = Math.max(1, min / pixels)
  const power = 10 ** Math.floor(Math.log10(target))
  return [1, 2, 5, 10].find(n => n * power >= target) * power
}

function drawGrid(ctx, g, options, palette, scale) {
  const { x1, x2, y1, y2, x0, y0, dx, dy, from, to, low, high, small } = g
  const unitX = tickInterval(dx, Math.max(g.cols <= 12 ? 18 : small ? 25 : 44, String(to).length * 8 + 10))
  const unitY = tickInterval(dy, small ? 12 : 15)
  const gridX = dx > 7 ? 1 : tickInterval(dx, 8)
  const gridY = dy > 7 ? 1 : tickInterval(dy, 8)
  const align = n => (Math.round(n * scale - .5) + .5) / scale
  ctx.save()
  if (options.grid) {
    ctx.beginPath()
    for (let i = Math.ceil(from / gridX) * gridX; i <= to; i += gridX) {
      const x = align(x0 + i * dx)
      ctx.moveTo(x, y1)
      ctx.lineTo(x, y2)
    }
    for (let b = Math.ceil(low / gridY) * gridY; b <= high; b += gridY) {
      const y = align(y0 - b * dy)
      ctx.moveTo(x1, y)
      ctx.lineTo(x2, y)
    }
    ctx.lineWidth = 1 / Math.min(scale, 1.5)
    ctx.strokeStyle = palette.grid
    ctx.stroke()
  }
  if (options.axes) {
    ctx.fillStyle = palette.ticks
    ctx.font = (small ? 9 : 11) + 'px monospace'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    for (let i = Math.ceil(from / unitX) * unitX; i <= to; i += unitX) {
      const x = x0 + i * dx
      if (x >= x1 && x <= x2) ctx.fillText(String(i), x, y2 + (small ? 9 : 15))
    }
    ctx.textAlign = 'right'
    for (let b = Math.ceil(low / unitY) * unitY; b <= high; b += unitY) {
      const y = y0 - b * dy
      if (y >= y1 && y <= y2) ctx.fillText(String(b), x1 - (small ? 6 : 12), y)
    }
    ctx.fillStyle = palette.label
    ctx.textAlign = 'center'
    ctx.font = (small ? 10 : 12) + 'px Inter, sans-serif'
    ctx.fillText('Step', g.cx, y2 + (small ? 25 : 38))
    ctx.translate(x1 - (small ? 18 : 31) - String(g.rows - 1).length * 7, g.cy)
    ctx.rotate(-Math.PI / 2)
    ctx.fillText('Bit position', 0, 0)
  }
  ctx.restore()
}

function drawCycle(ctx, g, cycle, color) {
  const start = g.x0 + (cycle.start - .5) * g.dx
  const end = start + (cycle.period + 1) * g.dx
  ctx.fillStyle = color + '16'
  ctx.fillRect(start, g.y1, end - start, g.y2 - g.y1)
  ctx.fillStyle = color + '23'
  // The last column is the repeated first column, outside the reported period.
  for (const x of [start, end - g.dx]) ctx.fillRect(x, g.y1, g.dx, g.y2 - g.y1)
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.strokeRect(start, g.y1, end - start, g.y2 - g.y1)
}

// Below a couple of pixels per cell, drawing a path per bit would make large
// runs expensive. Rasterize directly, retaining isolated bits even at fit zoom.
function raster(ctx, g, values, sizes, palette, parity, scale) {
  const left = Math.floor(g.x1 * scale), top = Math.floor(g.y1 * scale)
  const w = Math.ceil(g.x2 * scale) - left, h = Math.ceil(g.y2 * scale) - top
  const img = ctx.getImageData(left, top, w, h)
  const rgb = hex => hex.slice(1).match(/../g).map(n => parseInt(n, 16))
  const even = rgb(palette.even), odd = rgb(palette.odd)
  const mask = (1n << BigInt(g.high - g.low + 1)) - 1n
  for (let i = g.from; i <= g.to; i++) {
    if (sizes[i] <= g.low) continue
    const x = Math.floor((g.x0 + i * g.dx) * scale) - left
    if (x < 0 || x >= w) continue
    const bits = ((values[i] >> BigInt(g.low)) & mask).toString(2)
    const [r, green, b] = parity && values[i] & 1n ? odd : even
    const pitch = g.dy * scale
    const start = (g.y0 - (g.low + bits.length - 1) * g.dy) * scale - top
    let p = bits.indexOf('1')
    while (p >= 0) {
      const y = Math.floor(start + p * pitch)
      // All remaining bits in this pixel row would overwrite the same color.
      const next = pitch < 1 ? Math.max(p + 1, Math.ceil((y + 1 - start) / pitch)) : p + 1
      p = bits.indexOf('1', next)
      if (y < 0 || y >= h) continue
      const offset = 4 * (y * w + x)
      img.data[offset] = r
      img.data[offset + 1] = green
      img.data[offset + 2] = b
    }
  }
  ctx.putImageData(img, left, top)
}

function drawDots(ctx, g, values, sizes, palette, parity, scale) {
  if (Math.min(g.dx, g.dy) * scale < 2 || (g.to - g.from) * (g.high - g.low) > 2_000_000) {
    raster(ctx, g, values, sizes, palette, parity, scale)
    return
  }
  const mask = (1n << BigInt(g.high - g.low + 1)) - 1n
  const radius = g.diameter / 2
  for (let i = g.from; i <= g.to; i++) {
    if (sizes[i] <= g.low) continue
    const x = g.x0 + i * g.dx
    const bits = ((values[i] >> BigInt(g.low)) & mask).toString(2)
    ctx.fillStyle = parity && values[i] & 1n ? palette.odd : palette.even
    ctx.beginPath()
    for (let p = bits.indexOf('1'); p >= 0; p = bits.indexOf('1', p + 1)) {
      const y = g.y0 - (bits.length - p - 1 + g.low) * g.dy
      ctx.moveTo(x + radius, y)
      ctx.arc(x, y, radius, 0, Math.PI * 2)
    }
    ctx.fill()
  }
}

export function render(canvas, { g, options, scale, cycle }, values, sizes) {
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
  const palette = colors[options.theme]
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.fillStyle = palette.bg
  ctx.fillRect(0, 0, g.width + 1, g.height + 1)
  drawGrid(ctx, g, options, palette, scale)
  ctx.save()
  ctx.beginPath()
  ctx.rect(g.x1, g.y1, g.x2 - g.x1, g.y2 - g.y1)
  ctx.clip()
  if (cycle && options.highlight) drawCycle(ctx, g, cycle, palette.cycle)
  drawDots(ctx, g, values, sizes, palette, options.parity, scale)
  ctx.restore()
}
