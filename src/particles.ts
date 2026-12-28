import * as T from 'three'
import { clamp as sat, smooth, tau, seed, impactTime, decayStart, decayInterval, decayProducts, type EventLight } from './event.ts'
import { glow, nuclearMaterial } from './shaders/light.ts'
import type { Ion } from './elements'
import type { Engine } from './engine'

const obj = new T.Object3D()
const proton = new T.Color(0xff8136),
  neutron = new T.Color(0x257dff),
  electron = new T.Color(0x89faff)
const origin = new T.Vector3()
const berylliumTime = 390
const q = new T.Quaternion(),
  vec = new T.Vector3(),
  axis = new T.Vector3(0.26, 0.64, 0.22).normalize()

// Fill close-packed planes from the centre out, with fixed offsets per isotope.
const packed: T.Vector3[] = []
for (let k = -5; k <= 5; k++)
  for (let j = -6; j <= 6; j++)
    for (let i = -6; i <= 6; i++)
      packed.push(new T.Vector3(2 * i + ((j + k) & 1), Math.sqrt(3) * (j + (k & 1) / 3), Math.sqrt(8 / 3) * k))
packed.sort((a, b) => a.lengthSq() - b.lengthSq())
const cache = new Map<number, T.Vector3[]>()
function cluster(n: number) {
  if (!cache.has(n)) {
    const p = packed.slice(0, n).map((v) => v.clone())
    if (n === 4)
      p.splice(
        0,
        4,
        ...[
          [-1, -1, 1],
          [1, -1, -1],
          [-1, 1, -1],
          [1, 1, 1],
        ].map((v) => new T.Vector3(...v).multiplyScalar(Math.SQRT1_2)),
      )
    const avg = p.reduce((a, b) => a.add(b), new T.Vector3()).divideScalar(n)
    p.forEach((v) => v.sub(avg))
    cache.set(n, p)
  }
  return cache.get(n)!
}
function inputSize(mass: number, index: number, stage: number) {
  // Cancel the cube-root packing factor in atom() for the two Og reactants.
  if (stage === 9) return 0.82 * Math.cbrt(mass / 249)
  if (mass === 0) return 0.125
  if (mass === 1) return index === 1 ? 0.19 : 0.47
  return mass > 40 ? 0.78 : 0.61
}

export class Particles {
  root = new T.Group()
  dense = new T.SphereGeometry(1, 36, 24)
  light = new T.SphereGeometry(1, 14, 10)
  balls = new T.InstancedMesh(this.dense, nuclearMaterial(), 340)
  halo = glow(0x66cfff, 7.6)
  flash = glow(0xfff4cd, 10)
  flares = Array.from({ length: 3 }, () => glow(0xff7521, 3.6))
  high = true
  constructor(scene: T.Scene) {
    scene.add(this.root)
    this.root.add(this.balls, this.halo, this.flash, ...this.flares)
    this.balls.frustumCulled = false
    this.flash.position.set(0.65, 0.39, 1)
    this.balls.setColorAt(0, proton)
    for (const ion of [1, 2, 3, 4, 6, 8, 12, 16, 28, 48, 52, 56, 138, 197, 208, 238, 248, 249, 294])
      cluster(ion)
  }
  private atom([z, m]: Ion, center: T.Vector3, size: number, t: number, spread = 0, deform = 0) {
    const n = Math.max(1, m)
    const radius = size / (n === 1 ? 1 : n === 2 ? 2 : n === 4 ? 2.08 : Math.cbrt(n) * 1.16)
    const points = cluster(n)
    q.setFromAxisAngle(axis, t)
    for (let i = 0; i < n; i++) {
      const p = points[i],
        k = this.balls.count++
      const s = 1 + spread * seed(i + 7) * 9
      // Nearest neighbours are two radii apart. Apply the same strain to
      // centres and surfaces so the vibrating isotopes stay tangent, too.
      obj.scale.set(1 + deform, 1 - deform, 1)
      obj.position.copy(p).multiply(obj.scale).multiplyScalar(radius * s).applyQuaternion(q).add(center)
      if (spread > 0)
        obj.position.addScaledVector(vec.set(Math.sin(23 * i), Math.cos(81 * i), seed(i)), spread * 4)
      obj.quaternion.copy(q)
      obj.scale.multiplyScalar(radius * (1 - 0.67 * sat(spread)))
      obj.updateMatrix()
      this.balls.setMatrixAt(k, obj.matrix)
      this.balls.setColorAt(
        k,
        !m ? electron : Math.floor(((i + 1) * z) / n) > Math.floor((i * z) / n) ? proton : neutron,
      )
    }
  }
  update(e: Engine, t: number, event: EventLight) {
    const idle = e.phase === 'idle',
      stage = e.stage,
      fail = e.phase === 'failure',
      fusion = e.phase === 'fusion',
      ms = e.sceneAge
    const impact = impactTime(stage)
    const triple = stage === 2
    const pairing = triple && fusion ? smooth(ms / berylliumTime) : 0
    const capture = triple && fusion ? smooth((ms - berylliumTime) / (impact - berylliumTime)) : 0
    const { post, decayStep } = event
    const made = post >= 0
    const heavy = stage >= 6 && stage <= 8
    const power = e.angle(0) / 180
    const burst = made ? sat(post / 1100) : fail ? sat((ms - 310) / 790) : 0
    const shatter = fail && e.fault === 'shatter',
      quench = fail && e.fault === 'quench'
    const finished = e.final
    const sparkle = e.resonances > 0 && e.locks.some((l) => l?.perfect)
    const plasma = this.balls.material.uniforms
    plasma.heat.value = idle ? 0.13 : made ? event.flash : power * 0.36
    plasma.time.value = t
    plasma.tint.value.copy(event.tint)
    this.balls.geometry = stage > 5 || !this.high ? this.light : this.dense
    this.balls.count = 0
    this.flares.forEach(a => (a.visible = false))
    this.halo.material.uniforms.tint.value.copy(event.tint)
    this.halo.material.uniforms.power.value = idle ? 1.28 : made ? 1.26 : 0.16
    this.root.position.y = idle ? 0.037 * Math.sin(t * 1.35) : 0
    this.flash.material.uniforms.tint.value.copy(event.tint).lerp(white, 0.51)
    this.flash.material.uniforms.power.value = made ? (sparkle ? 2.5 : 2) * event.flash
      : fail ? 0.6 * (1 - burst) ** 4 : 0
    if (triple && fusion && !made) {
      const firstContact = Math.exp(-(((ms - berylliumTime) / 55) ** 2))
      this.flash.material.uniforms.power.value = 0.94 * firstContact + 1.4 * smooth((ms - impact + 75) / 75)
    }
    this.flash.visible = this.flash.material.uniforms.power.value > 0.01
    if (idle) {
      this.atom([8, 16], origin, 0.86, t * 0.31)
    } else if (made || e.phase === 'won') {
      const product = decayStep ? decayProducts[decayStep - 1].ion : e.data.product
      this.atom(
        product,
        origin,
        (stage === 0 ? 0.49 : 1) * (made ? 0.5 + 0.5 * smooth(post / 320) : 1),
        t * 1.8,
        0,
        stage === 7 ? 0.13 * Math.sin(t * 14) : 0,
      )
      // Time-stretch three successive alpha emissions for the finale.
      for (let j = 0; j < decayStep; j++) {
        const a = 0.27 + (j * tau) / 3,
          r = 0.83 + (post - decayStart - j * decayInterval) * 0.011
        this.atom([2, 4], vec.set(Math.cos(a) * r, Math.sin(a) * r, 0.56), 0.23, t * 4)
      }
    } else if (!finished) {
      const loading = e.phase === 'load' ? 1 - smooth(ms / 800) : 0
      // Let the first pair touch above the interaction point. The short-lived
      // beryllium nucleus then meets the remaining alpha from below.
      const be = pairing === 1
      if (be) {
        const size = 0.52 - 0.2 * capture
        this.atom([4, 8], vec.set(0, 0.23, 0), size, t * 5, 0, 0.12 * Math.sin(t * 54))
      }
      // Keep Ca outside Cf as the pair spirals inward. Compress both equally
      // just before contact instead of sending both centres through the origin.
      const finale = stage === 9 && fusion
      const orbit = finale ? smooth(ms / impact) : 0
      const compression = finale ? 1 - 0.38 * smooth((ms / impact - 0.78) / 0.22) : 1
      e.data.inputs.forEach((ion, i) => {
        if (be && i < 2) return
        const a = triple ? Math.PI / 6 + (i * tau) / 3 : Math.PI - i * Math.PI
        let r = heavy ? (i === 0 ? 0.32 : 1.75) : triple ? 1.31 : 1.15
        if (stage === 9) r = i === 0 ? 0.44 : 1.5
        r += loading * 1.25
        const approach = i < 2 ? pairing : capture
        if (triple && fusion) r -= approach * (i < 2 ? 0.85 : 0.73)
        else if (finale) r *= (1 - 0.20 * orbit) * compression
        else if (fusion) r *= 1 - smooth(ms / impact)
        if (fail) r = r * (1 - smooth(ms / 310)) + (shatter ? 0 : 0.32 + burst * 4)
        const angle = a + tau * orbit + (stage === 0 && fusion ? ms * 0.006 : 0)
        const jitter = power ** 2 * 0.021 * (1 - approach)
        const pos = this.flares[i].position
        pos.set(
          r * Math.cos(angle) + jitter * Math.sin(t * 71 + i),
          r * Math.sin(angle) + jitter * Math.cos(t * 109 + i) + (quench ? (i ? 1 : -1) * ms * 0.002 : 0),
          0,
        )
        const size = inputSize(ion[1], i, stage) * compression
        this.atom(
          ion,
          pos,
          size * (1 - event.compression * 0.68) * (1 - 0.46 * approach),
          t * (0.63 + power * 2) + i,
          shatter ? burst : 0,
          stage === 7 ? 0.16 * Math.sin(t * 12) : 0,
        )
        const flare = this.flares[i]
        flare.visible = true
        flare.position.z = -0.07
        flare.material.uniforms.tint.value.copy(ion[1] === 0 ? electron : event.tint)
        flare.material.uniforms.power.value = 0.84 + power * 0.66
      })
    }
    if (heavy && !finished && !made && !fail && e.phase !== 'load') {
      const count = stage === 6 ? 32 : stage === 7 ? 21 : 8
      for (let j = 0; j < count; j++) {
        const phase = (seed(j) + t * (0.33 + 0.52 * power) + (fusion ? ms / 400 : 0)) % 1
        const a = j * 2.39 + phase * 2.8 + t * 0.71
        const r = 0.68 + (1 - phase) * 2.3
        this.atom(
          [0, 1],
          vec.set(Math.cos(a) * r - 0.26, Math.sin(a) * r, 0.48 * Math.sin(a * 2)),
          0.045 + seed(39 + j) * 0.04,
          t,
        )
      }
    }
    if (made && stage === 4) {
      this.atom([2, 4], vec.set(0.76, 0.61, 0.12).multiplyScalar(0.6 + burst * 4.5), 0.31, t * 3)
    }
    this.balls.instanceMatrix.needsUpdate = this.balls.instanceColor!.needsUpdate = true
  }
}
const white = new T.Color(0xffffff)
