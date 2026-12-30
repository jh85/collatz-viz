// Build modest chunks so large exports never require a single huge JS string.
self.onmessage = ({ data: values }) => {
  let text = 'step,decimal,binary,bit_length,parity\r\n'
  const chunks = []
  for (const [step, n] of values.entries()) {
    const binary = n.toString(2)
    text += [step, n, binary, binary.length, n & 1n ? 'odd' : 'even'].join(',') + '\r\n'
    if (text.length > 1024 * 1024) {
      chunks.push(new Blob([text]))
      text = ''
    }
  }
  self.postMessage(new Blob([...chunks, text], { type: 'text/csv;charset=utf-8' }))
  self.close()
}
