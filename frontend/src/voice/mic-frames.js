// AudioWorklet: batch mono samples (~40ms) without playing the input back.
class MicFrames extends AudioWorkletProcessor {
  constructor() {
    super()
    this.frame = new Float32Array(2048)
    this.at = 0
  }
  process(inputs) {
    for (const sample of inputs[0]?.[0] || []) {
      this.frame[this.at++] = sample
      if (this.at === this.frame.length) {
        this.port.postMessage(this.frame, [this.frame.buffer])
        this.frame = new Float32Array(2048)
        this.at = 0
      }
    }
    return true
  }
}
registerProcessor('scamsaathi-mic-frames', MicFrames)
