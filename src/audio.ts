import { FUSION_RATE, type Engine } from './engine'
import { impactTime } from './event'

export class AudioRig {
  private ctx?: AudioContext
  private master?: GainNode
  private sweep?: OscillatorNode
  private volume?: GainNode
  private lastBeat = -1
  private effects = new Set<AudioScheduledSourceNode>()
  private track(source: AudioScheduledSourceNode) {
    this.effects.add(source)
    source.onended = () => this.effects.delete(source)
  }
  clearEffects() {
    for (const source of this.effects) source.stop()
    this.effects.clear()
    this.lastBeat = -1
  }
  wake(on: boolean) {
    if (!on || !window.AudioContext) return
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext())
      this.master = ctx.createGain()
      this.master.gain.value = 0.42
      this.master.connect(ctx.destination)
      const hum = ctx.createOscillator(),
        quiet = ctx.createGain()
      hum.frequency.value = 47
      quiet.gain.value = 0.078
      hum.connect(quiet).connect(this.master)
      hum.start()
      this.sweep = ctx.createOscillator()
      this.volume = ctx.createGain()
      this.volume.gain.value = 0
      this.sweep.connect(this.volume).connect(this.master)
      this.sweep.start()
    }
    void this.ctx.resume()
  }
  pause() {
    void this.ctx?.suspend()
  }
  private note(
    start: number,
    end: number,
    gain: number,
    duration: number,
    delay = 0,
    type: OscillatorType = 'sine',
  ) {
    const c = this.ctx
    if (!c || !this.master) return
    const osc = c.createOscillator(),
      v = c.createGain(),
      t = c.currentTime + delay
    osc.type = type
    osc.frequency.setValueAtTime(start, t).exponentialRampToValueAtTime(end, t + duration)
    v.gain
      .setValueAtTime(0.0001, t)
      .exponentialRampToValueAtTime(gain, t + 0.009)
      .exponentialRampToValueAtTime(0.0001, t + duration)
    osc.connect(v).connect(this.master)
    this.track(osc)
    osc.start(t)
    osc.stop(t + duration + 0.01)
  }
  decayClick() {
    this.note(3400, 620, 0.38, 0.055, 0, 'triangle')
  }
  lock(perfect: boolean, double: boolean) {
    this.note(295, 48, 0.48, 0.15, 0, 'triangle')
    this.note(3100, 1090, 0.087, 0.07)
    if (perfect) {
      this.note(988, 988, 0.22, 0.46)
      this.note(1482, 1482, 0.13, 0.61, 0.038)
      if (double) {
        this.note(494, 494, 0.21, 0.85)
        this.note(622, 622, 0.16, 0.72)
        this.note(740, 740, 0.13, 0.75)
      }
    }
  }
  private noise(c: AudioContext, seconds: number, fadeOut = false) {
    const source = c.createBufferSource()
    const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate)
    const samples = buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++)
      samples[i] = (Math.random() - 0.5) * (fadeOut ? (1 - i / samples.length) ** 3 : 1)
    source.buffer = buffer
    this.track(source)
    return source
  }
  private compression(duration: number) {
    const c = this.ctx
    if (!c || !this.master) return
    const start = c.currentTime, impact = start + duration
    const suction = this.noise(c, duration), band = c.createBiquadFilter(), level = c.createGain()
    band.type = 'bandpass'
    band.Q.value = 2.4
    band.frequency.setValueAtTime(4200, start).exponentialRampToValueAtTime(140, impact)
    level.gain.setValueAtTime(0, start).linearRampToValueAtTime(1.7, impact - 0.035).linearRampToValueAtTime(0, impact)
    suction.connect(band).connect(level).connect(this.master)
    suction.start(start)
    suction.stop(impact)
  }
  transition(e: Engine) {
    if (e.phase === 'load') this.note(78, 294, 0.2, 0.52)
    if (e.phase === 'fusion') {
      const pitch = 146.83 * 2 ** (e.stage / 12)
      const delay = impactTime(e.stage) / (1000 * FUSION_RATE)
      if (e.stage === 5) this.compression(delay)
      else this.note(70, 360, 0.32, delay)
      for (const ratio of [1, 1.5, 2, 2.5]) this.note(pitch * ratio, pitch * ratio, 0.2, 1.32, delay)
      this.note(158, 32, 0.8, 0.83, delay)
    }
    if (e.phase === 'failure') {
      this.note(190, 25, 0.75, 1.2, 0, 'triangle')
      const c = this.ctx
      if (!c || !this.master) return
      const src = this.noise(c, 1, true), filter = c.createBiquadFilter()
      filter.frequency.value = 950
      src.connect(filter).connect(this.master)
      src.start()
    }
  }
  update(e: Engine) {
    if (!this.ctx || !this.sweep || !this.volume) return
    const t = this.ctx.currentTime,
      i = e.active
    this.volume.gain.setTargetAtTime(i === null ? 0 : 0.044, t, 0.025)
    if (i !== null) this.sweep.frequency.setTargetAtTime(115 + e.angle(i) * 1.6, t, 0.022)
    const beat = e.phase === 'rescue' ? Math.floor(e.age / 440) : -1
    if (beat !== this.lastBeat && beat >= 0) {
      this.note(88, 40, 0.52, 0.2)
      this.note(73, 40, 0.41, 0.19, 0.145)
    }
    this.lastBeat = beat
  }
}
