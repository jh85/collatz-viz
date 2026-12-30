import { generate } from './sequence.js'

// The page already has step zero, so Stop can always preserve a valid prefix.
self.onmessage = ({ data }) => {
  let values = [], sizes = [], bytes = 0, sent = performance.now()
  for (const { value, bits, ...stats } of generate(data)) {
    if (stats.step > 0) {
      values.push(value)
      sizes.push(bits)
      bytes += 24 + (bits >> 3)
    }
    if (stats.reason !== 'running' || bytes >= 1024 * 1024 || performance.now() - sent >= 60) {
      self.postMessage({ values, sizes, stats })
      values = []
      sizes = []
      bytes = 0
      sent = performance.now()
    }
  }
  self.close()
}
