import { render } from './plot.js'

const values = [], sizes = []
self.onmessage = async ({ data }) => {
  if (data.values) {
    for (let i = 0; i < data.values.length; i++) {
      values.push(data.values[i])
      sizes.push(data.sizes[i])
    }
    return
  }
  const canvas = new OffscreenCanvas(Math.ceil(data.g.width * data.scale), Math.ceil(data.g.height * data.scale))
  render(canvas, data, values, sizes)
  if (data.png) {
    self.postMessage({ png: await canvas.convertToBlob() })
  } else {
    const bitmap = canvas.transferToImageBitmap()
    self.postMessage({ bitmap })
  }
}
