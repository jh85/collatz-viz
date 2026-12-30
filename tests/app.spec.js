import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { fitView, layout } from '../public/js/plot.js'

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => { throw error })
  await page.goto('/')
  await expect(page.locator('#status')).toHaveText('Reached 1')
})

async function submit(page, start, k, limit, expected) {
  await page.fill('#start', start)
  await page.fill('#multiplier', k)
  await page.fill('#limit', limit)
  await page.click('#generate')
  await expect(page.locator('#status')).toHaveText(expected)
}

async function geometry(page, cols, rows) {
  const [width, height] = await page.locator('#plot').evaluate(c => [c.clientWidth, c.clientHeight])
  return layout(width, height, cols, rows, { axes: true, size: 60, spacing: 100 }, fitView())
}

async function pixels(page, g, n) {
  return page.locator('#plot').evaluate((canvas, { g, n }) => {
    const ctx = canvas.getContext('2d')
    const strings = []
    for (let i = 0; i < n; i++) {
      let column = ''
      for (let bit = g.rows - 1; bit >= 0; bit--) {
        const [r, green, b] = ctx.getImageData(g.x0 + g.dx * i, g.y0 - g.dy * bit, 1, 1).data
        column += r > 200 && b < 160 ? 'O' : green > 160 && r < 130 ? 'E' : '0'
      }
      strings.push(column)
    }
    return strings
  }, { g, n })
}

test('rendered first eight columns for 27, parity and hover values', async ({ page }) => {
  await page.click('#examples')
  await page.getByText('Classic 27').click()
  await expect(page.locator('#steps')).toHaveText('70')
  const g = await geometry(page, 71, 13)
  const bits = ['11011', '101001', '111110', '11111', '101111', '1000111', '1101011', '10100001']
  const columns = bits.map(s => s.padStart(13, '0').replaceAll('1', s.endsWith('1') ? 'O' : 'E'))
  await expect.poll(() => pixels(page, g, 8)).toEqual(columns)
  await page.locator('#plot').hover({ position: { x: g.x0 + g.dx * 7, y: g.y0 - g.dy * 5 } })
  await expect(page.locator('#tip-step')).toHaveText('Step 7')
  await expect(page.locator('#tip-decimal')).toHaveText('161')
  await expect(page.locator('#tip-binary')).toHaveText('10100001')
  await expect(page.locator('#tip-length')).toHaveText('8')
  await expect(page.locator('#tip-bit')).toHaveText('5 → 1')
  await page.click('#parity')
  await expect.poll(() => pixels(page, g, 8)).toEqual(columns.map(c => c.replaceAll('O', 'E')))
})

test('base conversion, cycle reporting at the limit, settings and validation', async ({ page }) => {
  await page.fill('#start', '13')
  await page.click('#binary')
  await expect(page.locator('#start')).toHaveValue('1101')
  await page.locator('#shortcuts button').nth(1).click()
  await page.fill('#limit', '7')
  await page.click('#generate')
  await expect(page.locator('#status')).toHaveText('Cycle Detected')
  await expect(page.locator('#summary')).toContainText('Step 0')
  await expect(page.locator('#summary')).toContainText('Period · 7')
  await expect(page.locator('#summary code')).toHaveText('13 → 33 → 83 → 208 → 104 → 52 → 26')
  await expect(page.locator('#dimensions')).toHaveText('8 columns × 8 bits')
  await expect(page.locator('#cycle-label')).toBeVisible()
  const g = await geometry(page, 8, 8)
  await expect.poll(() => pixels(page, g, 8)).toEqual([13, 33, 83, 208, 104, 52, 26, 13].map(n =>
    n.toString(2).padStart(8, '0').replaceAll('1', n % 2 ? 'O' : 'E')))
  await page.click('#highlight')
  await expect(page.locator('#cycle-label')).toBeHidden()
  await page.click('#decimal')
  await page.fill('#multiplier', '0.0')
  await page.click('#generate')
  await expect(page.locator('#problem')).toContainText('positive multiplier')
  await submit(page, '5', '5', '8', 'Cycle Detected')
  await expect(page.locator('#summary')).toContainText('Step 1')
  await expect(page.locator('#steps')).toHaveText('8')
  await submit(page, '1', '1', '0', 'Reached 1')
  await expect(page.locator('#steps')).toHaveText('0')
  await submit(page, '27', '3', '0', 'Step Limit Reached')
  await expect(page.locator('#summary')).toContainText('does not establish divergence')
  await page.click('#reset')
  await expect(page.locator('#status')).toHaveText('Reached 1')
  await expect(page.locator('#steps')).toHaveText('60')
})

test('theme, toggles, sliders, pan and zoom survive a shared URL', async ({ page, context }) => {
  await page.click('#theme')
  await page.click('#binary')
  for (const key of ['grid', 'axes', 'highlight', 'parity']) await page.click('#' + key)
  await page.locator('#size').press('ArrowLeft')
  await page.locator('#spacing').press('ArrowRight')
  for (let i = 0; i < 3; i++) await page.click('#zoom-in')
  const box = await page.locator('#plot').boundingBox()
  await page.mouse.move(box.x + 350, box.y + 200)
  await page.mouse.down()
  await page.mouse.move(box.x + 230, box.y + 120, { steps: 4 })
  await page.mouse.up()
  await page.click('#share')
  await expect(page.locator('#toast')).toContainText('copied')
  const link = await page.evaluate(() => navigator.clipboard.readText())
  const data = new URLSearchParams(new URL(link).hash.slice(1))
  expect(data.get('n')).toBe('422555')
  expect(data.get('k')).toBe('3')
  expect(data.get('limit')).toBe('1000')
  expect(Number(data.get('x'))).toBeGreaterThan(.5)
  expect(Number(data.get('y'))).toBeLessThan(.5)
  const opened = await context.newPage()
  await opened.goto(link)
  await expect(opened.locator('#steps')).toHaveText('60')
  await expect(opened.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(opened.locator('#start')).toHaveValue((422555).toString(2))
  for (const key of ['grid', 'axes', 'highlight', 'parity']) await expect(opened.locator('#' + key)).not.toBeChecked()
  await expect(opened.locator('#size')).toHaveValue('59')
  await expect(opened.locator('#spacing')).toHaveValue('105')
  await expect(opened.locator('#zoom-percent')).toHaveText('195%')
  await opened.click('#fit')
  await expect(opened.locator('#zoom-percent')).toHaveText('100%')
  await opened.click('#fullscreen')
  await expect(opened.locator('#fullscreen')).toHaveAttribute('title', 'Exit full screen')
  await opened.click('#fullscreen')
})

test('CSV is exact and includes the repeat, PNG has a high-resolution matrix', async ({ page }) => {
  await submit(page, '13', '5', '7', 'Cycle Detected')
  async function save(type) {
    await page.click('#export')
    const started = page.waitForEvent('download')
    await page.click('#' + type)
    const download = await started
    expect(download.suggestedFilename()).toBe('collatz-13-k5.' + type)
    return readFile(await download.path())
  }
  const csv = (await save('csv')).toString().trim().split('\r\n')
  expect(csv.length).toBe(9)
  expect(csv[1]).toBe('0,13,1101,4,odd')
  expect(csv[4]).toBe('3,208,11010000,8,even')
  expect(csv[8]).toBe('7,13,1101,4,odd')
  const png = await save('png')
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  expect(png.readUInt32BE(16)).toBeGreaterThanOrEqual(3600)
  expect(png.readUInt32BE(20)).toBeGreaterThanOrEqual(1500)
})

test('large input and interruption preserve exact values and a usable UI', async ({ page }) => {
  await page.click('#binary')
  await submit(page, '1' + '0'.repeat(4096), '3', '5000', 'Reached 1')
  await expect(page.locator('#steps')).toHaveText('4,096')
  await expect(page.locator('#bits')).toHaveText('4,097')
  await page.click('#initial')
  await expect(page.locator('#detail-data')).toHaveValue(String(1n << 4096n))
  await page.keyboard.press('Escape')
  await page.click('#decimal')
  await page.fill('#start', '27')
  await page.fill('#multiplier', '7')
  await page.fill('#limit', '1000000')
  await page.click('#generate')
  await page.click('#stop')
  await expect(page.locator('#status')).toHaveText('Stopped')
  await expect(page.locator('#generate')).toBeEnabled()
  await expect(page.locator('#export')).toBeEnabled()
  await page.click('#reset')
  await expect(page.locator('#status')).toHaveText('Reached 1')
})

test('mobile layout and example navigation', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.click('#examples')
  await page.getByText('Cycle after one step').click()
  await expect(page.locator('#steps')).toHaveText('8')
  await expect(page.locator('#summary')).toContainText('Step 1')
  await expect(page.locator('#plot')).toBeInViewport()
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375)
  await page.click('#next-k')
  await expect(page.locator('#multiplier')).toHaveValue('5.1')
  await page.click('#generate')
  await expect(page.locator('#status')).toHaveText('Step Limit Reached')
  await expect(page.locator('#plot')).toBeInViewport()
})

test('decimal buttons, examples, plotted cycle and CSV use the same rule', async ({ page }) => {
  await page.click('#prev-k')
  await expect(page.locator('#multiplier')).toHaveValue('2.9')
  await page.fill('#start', '5')
  await page.fill('#limit', '3')
  await page.click('#generate')
  await expect(page.locator('#summary code')).toHaveText('5 → 7 → 10')
  await expect(page.locator('#used-k')).toHaveText('2.9')
  const g = await geometry(page, 4, 4)
  await expect.poll(() => pixels(page, g, 4)).toEqual(['0O0O', '0OOO', 'E0E0', '0O0O'])
  await page.click('#export')
  const started = page.waitForEvent('download')
  await page.click('#csv')
  const file = await started
  expect(file.suggestedFilename()).toBe('collatz-5-k2.9.csv')
  const rows = (await readFile(await file.path(), 'utf8')).trim().split('\r\n').slice(1)
  expect(rows.map(row => row.split(',')[1])).toEqual(['5', '7', '10', '5'])
  for (const [example, k, steps] of [['Just below 3', '2.9', '14'], ['Just above 3', '3.1', '26']]) {
    await page.click('#examples')
    await page.getByText(example).click()
    await expect(page.locator('#steps')).toHaveText(steps)
    await expect(page.locator('#used-k')).toHaveText(k)
    await expect(page.locator('#status')).toHaveText('Reached 1')
  }
})

test('a decimal just below 3 survives a shared link with exact results', async ({ page }) => {
  const k = '2.99999999999999999999999'
  await submit(page, '3', k, '3', 'Reached 1')
  await expect(page.locator('#peak')).toHaveText('4')
  await page.click('#share')
  await expect(page.locator('#toast')).toContainText('copied')
  const link = await page.evaluate(() => navigator.clipboard.readText())
  expect(new URLSearchParams(new URL(link).hash.slice(1)).get('k')).toBe(k)
  await page.goto(link)
  await page.reload()
  await expect(page.locator('#multiplier')).toHaveValue(k)
  await expect(page.locator('#used-k')).toHaveText(k)
  await expect(page.locator('#steps')).toHaveText('3')
  await expect(page.locator('#peak')).toHaveText('4')
})

test('a shared prefix of an interrupted run restores the last completed step', async ({ page }) => {
  await page.goto('/#n=27&k=7&limit=1000000&stoppedAt=125')
  await expect(page.locator('#status')).toHaveText('Stopped')
  await expect(page.locator('#steps')).toHaveText('125')
  await expect(page.locator('#limit')).toHaveValue('1000000')
  await page.click('#share')
  await expect(page.locator('#toast')).toContainText('copied')
  const link = await page.evaluate(() => navigator.clipboard.readText())
  expect(new URLSearchParams(new URL(link).hash.substring(1)).get('stoppedAt')).toBe('125')
})

test('dense plots can be inspected and enlarged after rendering', async ({ page }) => {
  await submit(page, '27', '7', '10000', 'Step Limit Reached')
  const plot = page.locator('#plot')
  await expect(plot).toHaveAttribute('aria-busy', 'false')
  await expect(page.locator('#dimensions')).toHaveText('10001 columns × 3860 bits')
  await plot.dblclick()
  await expect(plot).toHaveAttribute('aria-busy', 'false')
  await expect(page.locator('#zoom-percent')).not.toHaveText('100%')
  await plot.press('f')
  await expect(page.locator('#zoom-percent')).toHaveText('100%')
  await plot.press('ArrowRight')
  await expect(page.locator('#tip-decimal')).toHaveText('95')
  await plot.press('Escape')
  await expect(page.locator('#tooltip')).toBeHidden()
})
