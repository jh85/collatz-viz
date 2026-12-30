import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cellAt, fitView, layout, pan, zoomAt } from '../public/js/plot.js'

const config = { axes: true, size: 60, spacing: 100 }
const viewport = (view, options = config) => layout(1000, 480, 61, 24, options, view)

test('fit keeps dots square-spaced and inside the bounds from bit zero upwards', () => {
  const g = viewport(fitView())
  assert.equal(g.dx, g.dy)
  assert.equal(g.diameter, .6 * g.dy)
  assert.deepEqual(cellAt(g, g.x0, g.y0), { step: 0, bit: 0 })
  assert.deepEqual(cellAt(g, g.x0 + 60 * g.dx, g.y0 - 23 * g.dy), { step: 60, bit: 23 })
  assert.equal(cellAt(g, g.x1 - 1, g.y0), null)
  assert.equal(g.from, 0)
  assert.equal(g.to, 60)
  assert.equal(g.low, 0)
  assert.equal(g.high, 23)
})

test('pointer zoom anchors the chosen cell and drag pans both axes', () => {
  const view = fitView()
  let g = viewport(view)
  const x = g.x0 + g.dx * 20, y = g.y0 - g.dy * 15
  zoomAt(g, view, 3, x, y)
  g = viewport(view)
  assert.deepEqual(cellAt(g, x, y), { step: 20, bit: 15 })
  pan(g, view, g.dx * 2, g.dy)
  g = viewport(view)
  assert.deepEqual(cellAt(g, x, y), { step: 18, bit: 16 })
  assert.equal(viewport(view, { ...config, spacing: 50 }).dx * 2, viewport(view, { ...config, spacing: 50 }).dy)
})
