import { icon } from './icons.js'
import { outcomes, parseStart, parseMultiplier, formatMultiplier, adjustMultiplier, parseLimit } from './sequence.js'
import { fitView } from './plot.js'
import { Chart } from './chart.js'

const el = id => document.getElementById(id)
const defaults = { start: 422555n, k: parseMultiplier('3'), limit: 1000 }
const displayDefaults = { theme: 'dark', grid: true, axes: true, parity: true, highlight: true, size: 60, spacing: 100 }
const options = { ...displayDefaults }
const chart = new Chart(options, fitView())
const format = n => n.toLocaleString('en-US')
let base = 10, worker, run, timer, showStop

function toast(message) {
  clearTimeout(timer)
  el('toast').textContent = message
  el('toast').hidden = false
  timer = setTimeout(() => { el('toast').hidden = true }, 2800)
}

function details(title, text) {
  el('detail-title').textContent = title
  el('detail-data').value = text
  el('detail').showModal()
  el('detail-data').select()
}

function number(id, n) {
  const field = el(id)
  const text = format(n)
  if (field.textContent === text) return
  field.textContent = text
  field.title = n.toString()
  if (field.scrollWidth > field.clientWidth || text.length >= 7) {
    field.tabIndex = 0
    field.setAttribute('role', 'button')
    field.onclick = () => details(field.previousElementSibling.textContent, n.toString())
    field.onkeydown = e => { if (['Enter', ' '].includes(e.key)) field.click() }
  } else {
    field.removeAttribute('tabindex')
    field.removeAttribute('role')
    field.onclick = field.onkeydown = null
  }
}

function statistics() {
  const { params, values, sizes, stats } = run
  const { peakIndex, odd, even, step, reason, cycle } = stats
  number('initial', params.start)
  number('used-k', formatMultiplier(params.k))
  number('steps', step)
  number('peak', values[peakIndex])
  number('bits', sizes[peakIndex])
  number('odds', odd)
  number('evens', even)
  const status = el('status')
  status.dataset.reason = reason
  status.innerHTML = icon(reason === 'one' ? 'check' : cycle ? 'cycle' : 'info') + outcomes[reason]
  const summary = el('summary')
  summary.hidden = false
  if (cycle) {
    summary.textContent = 'Cycle start · Step ' + cycle.start + '  |  Period · ' + cycle.period
    const sequence = document.createElement('code')
    sequence.textContent = values.slice(cycle.start, step).join(' → ')
    summary.append(sequence)
  } else if (reason === 'limit') {
    summary.textContent = 'The step limit was reached. This does not establish divergence.'
  } else if (reason === 'memory') {
    summary.textContent = 'Stopped at the browser memory budget. The plot and exports contain the computed steps only.'
  } else if (reason === 'error') {
    summary.textContent = 'Calculation interrupted. Try a smaller input or fewer steps.'
  } else {
    summary.hidden = true
    summary.replaceChildren()
  }
  const running = reason === 'running'
  el('generate').disabled = running
  el('stop').disabled = !running
  if (!running) {
    clearTimeout(showStop)
    el('halt').hidden = true
  }
  el('export').disabled = el('share').disabled = running
}

function stop(reason = 'stop') {
  if (!worker) return
  worker.terminate()
  worker = null
  run.stats.reason = reason
  statistics()
  chart.update()
}

function generate(params, view = fitView(), stoppedAt = null) {
  worker?.terminate()
  clearTimeout(showStop)
  showStop = setTimeout(() => { el('halt').hidden = false }, 120)
  clearError()
  run = {
    params, values: [params.start], sizes: [params.start.toString(2).length],
    stats: { peakIndex: 0, step: 0, odd: 0, even: 0, reason: 'running', cycle: null }
  }
  chart.setRun(run, view)
  statistics()
  worker = new Worker(new URL('./compute-worker.js', import.meta.url), { type: 'module' })
  const active = worker
  worker.onerror = () => { if (worker === active) stop('error') }
  worker.onmessage = ({ data }) => {
    if (worker !== active) return
    for (let i = 0; i < data.values.length; i++) {
      run.values.push(data.values[i])
      run.sizes.push(data.sizes[i])
    }
    run.stats = data.stats
    if (stoppedAt !== null && run.stats.reason === 'limit') run.stats.reason = 'stop'
    if (run.stats.reason !== 'running') worker = null
    chart.append(data.values, data.sizes)
    statistics()
  }
  worker.postMessage({ ...params, limit: stoppedAt ?? params.limit })
}

function clearError() {
  el('problem').hidden = true
  document.querySelectorAll('[aria-invalid]').forEach(field => field.removeAttribute('aria-invalid'))
}

function invalid(field, error) {
  el('problem').textContent = error.message
  el('problem').hidden = false
  field.setAttribute('aria-invalid', 'true')
  field.focus()
}

function updateShortcuts() {
  let k
  try { k = parseMultiplier(el('multiplier').value) }
  catch { /* Allow incomplete decimals while the user is typing. */ }
  const text = k && formatMultiplier(k)
  for (const btn of el('shortcuts').children) btn.setAttribute('aria-pressed', btn.textContent === text)
  el('prev-k').disabled = !k || k.numerator * 10n <= k.denominator
  el('next-k').disabled = !k
}

function setBase(next) {
  base = next
  el('decimal').setAttribute('aria-pressed', base === 10)
  el('binary').setAttribute('aria-pressed', base === 2)
}

function fill({ start, k, limit }, nextBase = 10) {
  setBase(nextBase)
  el('start').value = start.toString(base)
  el('multiplier').value = formatMultiplier(k)
  el('limit').value = limit
  updateShortcuts()
}

function display() {
  document.documentElement.dataset.theme = options.theme
  const dark = options.theme === 'dark'
  el('theme').innerHTML = icon(dark ? 'sun' : 'moon')
  el('theme').title = dark ? 'Switch to light theme' : 'Switch to dark theme'
  el('theme').setAttribute('aria-label', el('theme').title)
  for (const field of el('display').querySelectorAll('input')) {
    const value = options[field.id]
    if (field.type === 'checkbox') field.checked = value
    else {
      field.value = value
      field.style.setProperty('--progress', (value - field.min) / (field.max - field.min) * 100 + '%')
      el(field.id + '-out').textContent = value + '%'
    }
  }
  if (run) chart.update()
}

el('parameters').oninput = e => {
  clearError()
  if (e.target.id === 'multiplier') updateShortcuts()
}
el('parameters').onsubmit = e => {
  e.preventDefault()
  clearError()
  let field = el('start')
  try {
    const start = parseStart(field.value, base)
    field = el('multiplier')
    const k = parseMultiplier(field.value)
    field = el('limit')
    const limit = parseLimit(field.value)
    generate({ start, k, limit })
    if (matchMedia('(max-width:960px)').matches) el('matrix').scrollIntoView({ block: 'start' })
  } catch (error) {
    invalid(field, error)
  }
}

for (const [id, radix] of [['decimal', 10], ['binary', 2]]) {
  el(id).onclick = () => {
    clearError()
    const field = el('start')
    try {
      if (field.value.trim()) field.value = parseStart(field.value, base).toString(radix)
      setBase(radix)
    } catch (error) { invalid(field, error) }
  }
}

el('shortcuts').onclick = e => {
  if (e.target.tagName !== 'BUTTON') return
  el('multiplier').value = e.target.textContent
  clearError()
  updateShortcuts()
}

for (const [id, diff] of [['prev-k', -1n], ['next-k', 1n]]) {
  el(id).onclick = () => {
    const field = el('multiplier')
    try {
      field.value = adjustMultiplier(parseMultiplier(field.value), diff)
      clearError()
      updateShortcuts()
    } catch (error) { invalid(field, error) }
  }
}

el('stop').onclick = el('halt').onclick = () => stop()
el('reset').onclick = () => {
  history.replaceState({}, '', location.pathname)
  Object.assign(options, displayDefaults)
  display()
  fill(defaults)
  generate(defaults)
}
el('theme').onclick = () => {
  options.theme = options.theme === 'light' ? 'dark' : 'light'
  display()
}
el('display').oninput = ({ target }) => {
  options[target.id] = target.type === 'checkbox' ? target.checked : Number(target.value)
  display()
}

function closeMenus() {
  for (const button of document.querySelectorAll('[aria-expanded=true]')) {
    button.setAttribute('aria-expanded', 'false')
    el(button.getAttribute('aria-controls')).hidden = true
  }
}
document.addEventListener('click', e => {
  const button = e.target.closest('button[aria-expanded]')
  const open = button?.getAttribute('aria-expanded') === 'false'
  closeMenus()
  if (open) {
    button.setAttribute('aria-expanded', 'true')
    el(button.getAttribute('aria-controls')).hidden = false
  }
})
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenus() })
el('example-menu').onclick = e => {
  const button = e.target.closest('[data-run]')
  if (!button) return
  const [start, k, limit] = button.dataset.run.split(',')
  const params = { start: BigInt(start), k: parseMultiplier(k), limit: Number(limit) }
  fill(params)
  generate(params)
}

function urlForRun() {
  const url = new URL(location.href)
  const { start, k, limit } = run.params
  const data = new URLSearchParams({ n: start, k: formatMultiplier(k), limit, base, ...options, ...chart.view })
  if (run.stats.reason === 'stop') data.set('stoppedAt', run.stats.step)
  // Keep large integers out of the HTTP request line.
  url.search = ''
  url.hash = data.toString()
  return url.href
}

function load() {
  const data = new URLSearchParams(location.hash.slice(1) || location.search)
  const view = fitView()
  Object.assign(options, displayDefaults)
  options.theme = data.get('theme') === 'light' ? 'light' : 'dark'
  for (const key of ['grid', 'axes', 'parity', 'highlight']) options[key] = data.get(key) !== 'false'
  for (const key of ['size', 'spacing']) {
    if (data.has(key)) {
      el(key).value = data.get(key)
      options[key] = Number(el(key).value)
    }
  }
  for (const key of ['zoom', 'x', 'y']) {
    const n = Number(data.get(key))
    if (data.has(key) && n >= (key === 'zoom' ? .25 : 0) && n <= (key === 'zoom' ? 1e7 : 1)) view[key] = n
  }
  display()
  try {
    const params = {
      start: parseStart(data.get('n') ?? String(defaults.start)),
      k: data.has('k') ? parseMultiplier(data.get('k')) : defaults.k,
      limit: parseLimit(data.get('limit') ?? String(defaults.limit))
    }
    fill(params, data.get('base') === '2' ? 2 : 10)
    const stoppedAt = data.has('stoppedAt') ? parseLimit(data.get('stoppedAt')) : null
    generate(params, view, stoppedAt !== null && stoppedAt < params.limit ? stoppedAt : null)
  } catch {
    toast('Invalid link. Showing the default sequence.')
    fill(defaults)
    generate(defaults)
  }
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // LAN HTTP origins may lack the asynchronous Clipboard API.
    const field = document.createElement('textarea')
    field.value = text
    field.style.cssText = 'position:fixed;left:-200vw;top:0'
    const parent = el('detail').open ? el('detail') : document.body
    parent.append(field)
    field.select()
    try { return document.execCommand('copy') }
    catch { return false }
    finally { field.remove() }
  }
}

el('share').onclick = async () => {
  const url = urlForRun()
  if (await copy(url)) toast('Link copied to clipboard')
  else details('Share this view', url)
}
el('copy').onclick = async () => {
  if (await copy(el('detail-data').value)) {
    el('detail').close()
    toast('Copied to clipboard')
  } else el('detail-data').select()
}

function download(blob, type, { start, k }) {
  if (!blob) return toast('Export failed. Try a shorter sequence.')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = 'collatz-' + start.toString().slice(0, 25) + '-k' + formatMultiplier(k).slice(0, 32) + '.' + type
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
el('png').onclick = async () => {
  const params = run.params
  el('png').disabled = true
  try { download(await chart.png(), 'png', params) }
  finally { el('png').disabled = false }
}
el('csv').onclick = () => {
  const params = run.params
  el('csv').disabled = true
  const exporter = new Worker(new URL('./csv-worker.js', import.meta.url), { type: 'module' })
  exporter.onmessage = ({ data }) => { el('csv').disabled = false; download(data, 'csv', params) }
  exporter.onerror = () => { el('csv').disabled = false; download(null, 'csv', params) }
  exporter.postMessage(run.values)
}

window.addEventListener('hashchange', load)
load()
