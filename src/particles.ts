import * as T from 'three'
import { Effects } from './shaders/effects'
import { glow, nuclearMaterial } from './shaders/light'
import type { Ion } from './elements'
import type { Engine } from './engine'

const tau = Math.PI * 2
const sat = (x: number) => Math.max(0, Math.min(1, x))
const smooth = (x: number) => sat(x) ** 2 * (3 - 2 * sat(x))
const obj = new T.Object3D()
const proton = new T.Color(0xff3516),
  neutron = new T.Color(0x398bdd),
  electron = new T.Color(0xafffff)
const origin = new T.Vector3()
const q = new T.Quaternion(),
  vec = new T.Vector3(),
  axis = new T.Vector3(0.26, 0.64, 0.22).normalize()
const seed = (i: number) => Math.abs(Math.sin(i * 174.18 + 13.8) * 253.15) % 1

// Fill close-packed planes from the centre out, with fixed offsets per isotope.
const packed: T.Vector3[] = []
for (let k = -5; k <= 5; k++)
  for (let j = -6; j <= 6; j++)
    for (let i = -6; i <= 6; i++)
      packed.push(new T.Vector3(2 * i + ((j + k) & 1), Math.sqrt(3) * (j + (k & 1) / 3), 1.633 * k))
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
        ].map((v) => new T.Vector3(...v).multiplyScalar(0.69)),
      )
    const avg = p.reduce((a, b) => a.add(b), new T.Vector3()).divideScalar(n)
    p.forEach((v) => v.sub(avg))
    cache.set(n, p)
  }
  return cache.get(n)!
}
function orbit(i: number) {
  const g = new T.Group()
  const color = i === 1 ? 0xff942e : 0x50caff
  const path = new T.CatmullRomCurve3(
    Array.from({ length: 96 }, (_, k) => {
      const a = (k * tau) / 96
      return new T.Vector3(Math.cos(a) * 2.21, Math.sin(a) * 0.69, Math.sin(a) * 1.12)
    }),
    true,
  )
  for (const [w, opacity] of [
    [0.013, 0.94],
    [0.037, 0.22],
    [0.085, 0.06],
  ]) {
    g.add(
      new T.Mesh(
        new T.TubeGeometry(path, 112, w, 5, true),
        new T.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          blending: T.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      ),
    )
  }
  const dot = new T.Mesh(
    new T.SphereGeometry(0.067, 16, 12),
    new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
  )
  const aura = glow(color, 0.89)
  aura.material.uniforms.power.value = 2
  dot.add(aura)
  g.add(dot)
  return { g, dot }
}

export class Particles {
  root = new T.Group()
  effects = new Effects(this.root)
  dense = new T.SphereGeometry(1, 24, 16)
  light = new T.SphereGeometry(1, 12, 8)
  balls = new T.InstancedMesh(this.dense, nuclearMaterial(), 340)
  shells = [orbit(0), orbit(1), orbit(2)]
  halo = glow(0xff6327, 4.7)
  flash = glow(0xfff4cd, 9)
  shock = glow(0xff9446, 10, 10, true)
  flares = Array.from({ length: 3 }, () => glow(0xff7521, 2.4))
  beams = Array.from({ length: 3 }, () => glow(0x39bfff, 1, 1))
  sparks = new T.InstancedMesh(
    new T.SphereGeometry(1, 6, 4),
    new T.MeshBasicMaterial({
      toneMapped: false,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
    360,
  )
  steam = Array.from({ length: 14 }, () => glow(0xdbf8ff, 2.2))
  high = true
  constructor(scene: T.Scene) {
    scene.add(this.root)
    this.root.add(
      this.balls,
      this.halo,
      this.flash,
      this.shock,
      this.sparks,
      ...this.shells.map((s) => s.g),
      ...this.flares,
      ...this.beams,
      ...this.steam,
    )
    this.balls.frustumCulled = this.sparks.frustumCulled = false
    this.halo.position.z = -1.24
    this.flash.position.z = 2
    this.shock.position.z = 1.6
    this.balls.setColorAt(0, proton)
    this.sparks.setColorAt(0, electron)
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
      obj.position
        .copy(p)
        .multiplyScalar(radius * 0.97 * s)
        .applyQuaternion(q)
      obj.position.x *= 1 + deform
      obj.position.y *= 1 - deform
      obj.position.add(center)
      if (spread > 0)
        obj.position.addScaledVector(vec.set(Math.sin(23 * i), Math.cos(81 * i), seed(i)), spread * 4)
      obj.scale.setScalar(radius * (1 - 0.67 * sat(spread)))
      obj.updateMatrix()
      this.balls.setMatrixAt(k, obj.matrix)
      this.balls.setColorAt(
        k,
        !m ? electron : Math.floor(((i + 1) * z) / n) > Math.floor((i * z) / n) ? proton : neutron,
      )
    }
  }
  update(e: Engine, t: number) {
    const idle = e.phase === 'idle',
      stage = e.stage,
      fail = e.phase === 'failure',
      fusion = e.phase === 'fusion',
      ms = e.age
    const impact = stage === 2 ? 710 : stage === 9 ? 860 : 420
    const post = ms - impact
    const made = fusion && post >= 0
    const heavy = stage >= 6 && stage <= 8
    const hue = idle ? 0x258cff : e.data.tint
    const power = e.angle(0) / 180,
      field = e.angle(1) / 180
    const burst = made ? sat(post / 1100) : fail ? sat((ms - 310) / 790) : 0
    const shatter = fail && e.fault === 'shatter',
      quench = fail && e.fault === 'quench'
    const firework = stage === 9 && made && post >= 1320
    const decayStep = firework ? Math.min(3, 1 + Math.floor((post - 1320) / 365)) : 0
    const decayAge = (post - 1320) % 365
    const finished = e.final
    const sparkle = e.resonances > 0 && e.locks.some((l) => l?.perfect)
    const heat = idle || finished ? 0 : made ? 0.8 * (1 - burst) : 0.85 * power
    this.balls.material.uniforms.heat.value = heat
    this.balls.material.uniforms.coat.value = made && [4, 5, 6].includes(stage) ? 0.86 : 0
    this.balls.material.uniforms.metal.value.setHex(
      stage === 6 ? 0xffb629 : stage === 5 ? 0x42546e : 0x78bddd,
    )
    this.effects.update(e, t, made, post)
    this.balls.geometry = stage > 5 || !this.high ? this.light : this.dense
    this.balls.count = 0
    this.flares.forEach((a) => (a.visible = false))
    this.beams.forEach((a) => (a.visible = false))
    this.halo.material.uniforms.tint.value.setHex(idle ? 0x106dff : hue)
    this.halo.material.uniforms.power.value = idle ? 0.62 : made ? 0.52 : 0.16
    this.root.position.y = idle ? 0.047 * Math.sin(t * 1.35) : made ? 0.25 * smooth(burst) : 0
    if (idle) {
      this.atom([8, 16], origin, 0.98, t * 0.42)
    } else if (made || e.phase === 'won') {
      const product: Ion = decayStep ? [118 - 2 * decayStep, 294 - 4 * decayStep] : e.data.product
      this.atom(
        product,
        origin,
        (stage === 0 ? 0.49 : 1) * (0.5 + 0.5 * smooth(post / 320)),
        t * 1.8,
        0,
        stage === 7 ? 0.13 * Math.sin(t * 14) : 0,
      )
      // Time-stretch three successive alpha emissions for the finale.
      for (let j = 0; j < decayStep; j++) {
        const a = 0.27 + (j * tau) / 3,
          r = 0.83 + (post - 1320 - j * 365) * 0.011
        this.atom([2, 4], vec.set(Math.cos(a) * r, Math.sin(a) * r, 0.56), 0.23, t * 4)
      }
    } else if (!finished) {
      const triple = stage === 2
      const loading = e.phase === 'load' ? 1 - smooth(ms / 800) : 0
      const be = triple && fusion && ms >= 390
      if (be) this.atom([4, 8], origin, 0.68, t * 5, 0, 0.19 * Math.sin(t * 54))
      e.data.inputs.forEach((ion, i) => {
        if (be && i < 2) return
        const a = triple ? Math.PI / 6 + (i * tau) / 3 : Math.PI - i * Math.PI
        let r = heavy || stage === 9 ? (i === 0 ? 0.32 : 1.75) : triple ? 1.31 : 1.15
        r += loading * 3.1
        if (fusion) r *= 1 - smooth(triple && i < 2 ? ms / 390 : triple ? (ms - 355) / 355 : ms / impact)
        if (fail) r = r * (1 - smooth(ms / 310)) + (shatter ? 0 : 0.32 + burst * 4)
        const angle =
          stage === 9 && i === 1 && fusion
            ? a + tau * smooth(ms / impact)
            : a + (stage === 0 && fusion ? ms * 0.006 : 0)
        if (stage === 9 && i === 1 && fusion) r += 1.38 * Math.sin((ms / impact) * Math.PI)
        const jitter = power ** 2 * 0.07
        const pos = this.flares[i].position
        pos.set(
          r * Math.cos(angle) + jitter * Math.sin(t * 71 + i),
          r * Math.sin(angle) + jitter * Math.cos(t * 109 + i) + (quench ? (i ? 1 : -1) * ms * 0.002 : 0),
          0,
        )
        const size =
          ion[1] === 0
            ? 0.125
            : ion[1] === 1 && i === 1
              ? 0.19
              : ion[1] === 1
                ? 0.47
                : ion[1] > 40
                  ? 0.78
                  : 0.61
        this.atom(
          ion,
          pos,
          size,
          t * (0.63 + power * 2) + i,
          shatter ? burst : 0,
          stage === 7 ? 0.16 * Math.sin(t * 12) : 0,
        )
        const flare = this.flares[i]
        flare.visible = true
        flare.position.z = -0.42
        flare.material.uniforms.tint.value.setHex(ion[1] === 0 || power > 0.75 ? 0x46caff : hue)
        flare.material.uniforms.power.value = 0.52 + power * 0.4
        const beam = this.beams[i]
        beam.visible = true
        beam.position.set((Math.cos(angle) * (r + 4.4)) / 2, (Math.sin(angle) * (r + 4.4)) / 2, -0.18)
        beam.scale.set(Math.max(0.01, 5.1 - r), 0.23 + power * 0.38 - field * 0.13, 1)
        beam.rotation.z = angle
        beam.material.uniforms.tint.value.setHex(ion[1] === 0 ? 0x43ccff : hue)
        beam.material.uniforms.power.value = 0.54 + power * 0.75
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
    const emit = stage === 9 ? 3 : stage === 1 || stage === 4 ? 1 : 0
    if (made)
      for (let i = 0; i < emit; i++) {
        const a = (i * tau) / 3 + 0.51
        this.atom(
          stage === 4 ? [2, 4] : [0, 1],
          vec.set(Math.cos(a), Math.sin(a), 0.12).multiplyScalar(0.6 + burst * 11),
          stage === 4 ? 0.31 : 0.12,
          t * 3,
        )
      }
    this.balls.instanceMatrix.needsUpdate = this.balls.instanceColor!.needsUpdate = true
    this.shells.forEach(({ g, dot }, i) => {
      g.visible = idle || made || e.phase === 'won' || e.phase === 'field' || e.phase === 'rescue'
      const a = t * (1.15 + i * 0.39) + i * 2.35
      g.rotation.z = [0.35, -0.84, 1.37][i] + 0.13 * Math.sin(t * 0.53)
      g.rotation.y = 0.23 * Math.sin(t * 0.75 + i)
      dot.position.set(Math.cos(a) * 2.21, Math.sin(a) * 0.69, Math.sin(a) * 1.12)
      g.scale.setScalar(idle ? 0.91 : made ? smooth(post / 390) * (0.73 + i * 0.075) : 1.04 - 0.37 * field)
      dot.visible = idle || made || e.phase === 'won'
    })
    this.flash.visible = made || burst > 0 || e.phase === 'rescue' || (fusion && heavy)
    this.flash.material.uniforms.tint.value.setHex(
      fail && !shatter && !quench ? 0x49ccff : quench || e.phase === 'rescue' ? 0xff8a20 : hue,
    )
    this.flash.material.uniforms.power.value = made
      ? (sparkle ? 3 : 1.9) * Math.exp(-post / 146) + (firework ? 0.86 * Math.exp(-decayAge / 64) : 0)
      : fail
        ? 0.65 * (1 - burst) ** 4
        : 0.11 * (1 + Math.cos(ms * 0.014))
    this.shock.visible = made || burst > 0
    this.shock.material.uniforms.tint.value.copy(this.flash.material.uniforms.tint.value)
    this.shock.material.uniforms.power.value = firework ? 1 - decayAge / 365 : 1 - burst
    this.shock.scale.setScalar(
      firework ? 0.1 + decayAge / 280 : stage === 5 && made ? 1.3 * (1 - burst) ** 4 : 0.2 + burst * 1.5,
    )
    this.steam.forEach((s, i) => {
      s.visible = quench && burst > 0
      if (s.visible) {
        s.position.set((i % 2 ? 1 : -1) * (3.1 - seed(i) * burst * 3), burst * (seed(i + 1) * 4 - 1), 0.7)
        s.scale.setScalar(0.25 + burst * 2)
        s.material.uniforms.power.value = 0.27 * (1 - burst ** 3)
      }
    })
    this.sparks.count = this.high ? 330 : 135
    for (let i = 0; i < this.sparks.count; i++) {
      const a = seed(i) * tau + t * (0.07 + seed(i + 72) * 0.11)
      let r = 0.67 + seed(i + 111) * 3.9
      let length = 0.014 + seed(i + 21) ** 4 * 0.084
      let dir = a + 1.57
      if (burst > 0 || firework) {
        r = (firework ? ((post - 1320 + (i % 3) * 210) % 740) / 740 : burst) * (2 + seed(i + 1) * 10)
        length = 0.03 + seed(i + 21) * 0.27
        dir = a
      } else if (heavy && !idle) {
        r = 4 * (1 - ((t * 1.7 + seed(i + 111)) % 1))
        dir = a
      }
      obj.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.87, seed(i + 2) * 3.1 - 1.6)
      const w = (0.006 + seed(i + 34) ** 4 * 0.023) * (0.86 + 0.36 * Math.sin(t * 3 + i))
      obj.rotation.z = dir
      obj.scale.set(length, w, w)
      obj.updateMatrix()
      this.sparks.setMatrixAt(i, obj.matrix)
      this.sparks.setColorAt(
        i,
        vecColor.setHex(
          firework
            ? [0xffc448, 0x88fcff, 0xd18aff, 0xff6699][i % 4]
            : i % 4 === 0
              ? 0xffaa4a
              : i % 3 === 0
                ? 0xe1fcff
                : idle
                  ? 0x369eff
                  : hue,
        ),
      )
    }
    obj.rotation.z = 0
    this.sparks.instanceMatrix.needsUpdate = this.sparks.instanceColor!.needsUpdate = true
  }
}
const vecColor = new T.Color()
