import * as T from 'three'
import type { Engine } from './engine'

export const tau = 2 * Math.PI
export const clamp = (x: number) => Math.min(1, Math.max(0, x))
export const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
export const seed = (i: number) => Math.abs(Math.sin(i * 174.18 + 13.8) * 253.15) % 1
export const impactTime = (stage: number) => stage === 2 ? 710 : stage === 9 ? 860 : 420

// The cutaway barrel runs along X. Each neutral track terminates on the
// inner face of a physical sensor. Flight times are slowed for readability.
export const pitch = 0.43
export const sector = tau / 56
export const bore = 3.42
export const deposits = [
  [-8, 46], [-7, 36], [2, 34], [3, 43], [-3, 47], [6, 39], [-8, 42], [0, 40],
].map(([column, row], i) => {
  const end = new T.Vector3(column * pitch, bore * Math.cos(row * sector), bore * Math.sin(row * sector))
  const neutron = i % 3 === 1
  const arrival = end.length() * (neutron ? 62 : 34)
  return { column, row, end, neutron, arrival }
})

export const decayProducts = [
  { ion: [116, 290], label: '²⁹⁰Lv' },
  { ion: [114, 286], label: '²⁸⁶Fl' },
  { ion: [112, 282], label: '²⁸²Cn' },
] as const
export const decayStart = 1320
export const decayInterval = 365
const white = new T.Color(0xffffff)

// Single timeline for the camera, detector response, beam and particle effects.
export class EventLight {
  tint = new T.Color()
  post = -1
  flash = 0
  decayStep = 0
  intensity = 0
  compression = 0
  update(e: Engine, t: number) {
    const p = e.phase
    this.post = p === 'fusion' ? e.sceneAge - impactTime(e.stage) : -1
    this.compression = p === 'fusion' && e.stage === 5 && this.post < 0 ? smooth(e.sceneAge / impactTime(e.stage)) : 0
    const age = this.post - decayStart
    this.decayStep = e.stage === 9 && age >= 0 ? Math.min(decayProducts.length, 1 + Math.floor(age / decayInterval)) : 0
    const sinceEmission = age - (this.decayStep - 1) * decayInterval
    const decay = this.decayStep ? Math.exp(-sinceEmission / 93) : 0
    this.flash = this.post < 0 ? 0 : Math.exp(-this.post / 185) + 0.68 * decay
    if (e.stage === 8 && this.post >= 175) this.flash += 0.45 * Math.exp(-(this.post - 175) / 140)
    this.tint.setHex(p === 'idle' ? 0x66dbff : p === 'rescue' ? 0xff8626 : p === 'failure' ? 0xff4933 : e.data.tint)
    if (e.stage === 5) this.tint.lerp(white, this.compression * 0.6 + this.flash * 0.36)
    this.intensity = p === 'idle' ? 0.36 + 0.06 * Math.sin(t * 1.8)
      : e.final ? 0.16
      : p === 'rescue' ? 1.4 + 0.45 * Math.sin(e.age * 0.012)
      : p === 'failure' ? 0.65 * (1 - smooth(e.age / 1100))
      : p === 'load' ? 0.14 + 0.32 * smooth(e.age / 800)
      : p === 'fusion' ? (this.post < 0 ? 1.1 + smooth(e.sceneAge / impactTime(e.stage)) : 0.3 + this.flash * 4.5)
      : 0.46 + 0.56 * e.angle(0) / 180 + (p === 'field' ? 0.38 + 0.25 * e.angle(1) / 180 : 0)
  }
}
