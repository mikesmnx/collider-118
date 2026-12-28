import * as T from 'three'
import { casing, glow, viewport } from './shaders/light'
import type { Engine } from './engine'
const tau = 2 * Math.PI
const steel = 0x516276,
  black = 0x202c3b,
  silver = 0x94a6b0,
  copper = 0xd27639
const ice = 0x82e9ff,
  blue = 0x199eff,
  orange = 0xff7222
const tmp = new T.Object3D()
type Part = { matrix: T.Matrix4; color: T.Color }
class Parts {
  sets = new Map<string, Part[]>()
  add(a: number, r: number, z: number, w: number, h: number, d: number, c: number, kind = 'box') {
    tmp.position.set(Math.cos(a) * r, Math.sin(a) * r, z)
    tmp.rotation.set(0, 0, a)
    tmp.scale.set(w, h, d)
    tmp.updateMatrix()
    if (!this.sets.has(kind)) this.sets.set(kind, [])
    this.sets.get(kind)!.push({ matrix: tmp.matrix.clone(), color: new T.Color(c) })
  }
  build(root: T.Object3D, material: T.Material) {
    for (const [kind, parts] of this.sets) {
      const shape =
        kind === 'bolt' ? new T.CylinderGeometry(0.5, 0.5, 1, 6).rotateX(Math.PI / 2) : new T.BoxGeometry()
      const light = kind === 'light' || kind === 'haze'
      const mesh = new T.InstancedMesh(
        kind === 'haze' ? new T.PlaneGeometry() : shape,
        light
          ? new T.MeshBasicMaterial({
              toneMapped: false,
              transparent: kind === 'haze',
              depthWrite: kind !== 'haze',
              blending: kind === 'haze' ? T.AdditiveBlending : T.NormalBlending,
            })
          : material,
        parts.length,
      )
      if (kind === 'haze') {
        mesh.material.onBeforeCompile = (s) => {
          s.vertexShader =
            'varying vec2 coord;\n' + s.vertexShader.replace('#include <uv_vertex>', 'coord=uv;')
          s.fragmentShader =
            'varying vec2 coord;\n' +
            s.fragmentShader.replace(
              '#include <opaque_fragment>',
              `diffuseColor.a=.72*pow(max(0.,1.-length((coord-.5)*2.)),2.2);\n#include <opaque_fragment>`,
            )
        }
      }
      parts.forEach((p, i) => {
        mesh.setMatrixAt(i, p.matrix)
        mesh.setColorAt(i, p.color)
      })
      root.add(mesh)
    }
  }
  lamp(a: number, r: number, z: number, w: number, h: number, c: number) {
    this.add(a, r, z, w, h, 0.025, c, 'light')
    this.add(a, r, z + 0.045, w + 0.96, h + 0.84, 1, c, 'haze')
  }
}
export class Chamber {
  barrel = new T.Group()
  iris = new T.Group()
  injectors = new T.Group()
  extra = new T.Group()
  metal = casing()
  aura = glow(0x0569ed, 8)
  alert = glow(orange, 9, 9, true)
  constructor(scene: T.Scene) {
    scene.add(this.barrel, this.iris, this.injectors, this.aura, this.alert, this.extra)
    this.aura.position.z = -3.2
    this.alert.position.z = 1.5
    const base = new Parts(),
      mag = new Parts(),
      detail = new Parts(),
      arms = new Parts()
    const rings = (root: T.Group, r: number, z: number, w: number, c: number, lit = false) => {
      const geo = new T.TorusGeometry(r, w, 8, 144)
      const m = new T.InstancedMesh(geo, lit ? new T.MeshBasicMaterial({ toneMapped: false }) : this.metal, 1)
      m.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0, z))
      m.setColorAt(0, new T.Color(c))
      root.add(m)
    }
    for (const [r, z, w, col] of [
      [3, -4.8, 0.12, steel],
      [3.3, -3.6, 0.06, silver],
      [3.48, -2.8, 0.12, black],
      [3.7, -2.4, 0.08, copper],
      [3.86, -2.35, 0.055, silver],
      [4.3, -2, 0.22, steel],
      [4.55, -1.7, 0.1, black],
      [5.3, -1.15, 0.12, silver],
      [5.56, -0.88, 0.08, copper],
      [5.74, -0.82, 0.095, copper],
      [6.36, -0.4, 0.16, black],
      [6.72, -0.2, 0.12, steel],
      [7.6, 0.3, 0.2, silver],
      [8.65, 1, 0.1, copper],
      [9, 1.2, 0.18, steel],
    ]) {
      rings(this.barrel, r, z, w, col)
    }
    rings(this.iris, 3.04, -1.95, 0.105, steel)
    rings(this.iris, 2.95, -1.95, 0.016, ice, true)
    rings(this.barrel, 4.52, -1.56, 0.022, blue, true)
    rings(this.barrel, 6.53, -0.26, 0.019, orange, true)
    for (let i = 0; i < 120; i++) {
      const a = (i * tau) / 120
      base.add(a, 3.4, -4.2, 0.4, 0.166, 2.6, i % 2 ? steel : black)
      base.add(a, 4.23, -2.6, 0.55, 0.204, 1.2, i % 5 ? black : steel)
      base.add(a, 5.1, -1.92, 0.98, 0.249, 1.05, i % 2 ? steel : black)
      base.add(a, 6.17, -1.56, 0.76, 0.304, 1.9, i % 5 ? black : steel)
      base.add(a, 8.25, -0.92, 3.7, 0.394, 1.55, black)
      detail.add(a, 5.36, -1.1, 0.07, 0.07, 0.12, silver, 'bolt')
      detail.add(a, 3.76, -2.12, 0.12, 0.028, 0.02, i % 5 ? steel : silver)
      if (i % 5 !== 0) base.add(a, 4.19, -1.97, 0.047, 0.168, 0.03, i % 5 === 1 ? ice : blue, 'light')
      if (i % 5 !== 0) base.add(a, 6.12, -0.57, 0.14, 0.08, 0.03, i % 5 === 1 ? orange : copper, 'light')
      mag.add(a, 3.26, -2.34, 0.42, 0.15, 0.65, i % 3 === 0 ? black : steel)
      if (i % 3 !== 0) mag.add(a, 3.16, -1.98, 0.034, 0.105, 0.02, blue, 'light')
    }
    for (let i = 0; i < 24; i++) {
      const a = (i * tau) / 24
      mag.add(a, 3.45, -2.23, 0.43, 0.75, 0.59, black)
      mag.add(a, 3.44, -1.91, 0.37, 0.67, 0.085, steel)
      mag.lamp(a, 3.42, -1.84, 0.086, 0.51, i % 3 ? ice : orange)
      base.add(a, 4.83, -1.45, 0.46, 1.13, 0.34, steel)
      base.add(a, 4.84, -1.25, 0.33, 1.05, 0.08, black)
      for (let j = -3; j <= 3; j++) {
        const b = a + j * 0.031
        base.add(b, 4.83, -1.19, 0.25, 0.115, 0.09, copper)
        detail.add(b, 4.78, -1.13, 0.032, 0.103, 0.015, 0xffac54)
      }
      base.add(a, 7.44, 0.05, 1.82, 1.65, 0.73, black)
      base.add(a, 7.55, 0.46, 1.72, 1.47, 0.15, steel)
      base.add(a, 7.52, 0.56, 1.59, 1.38, 0.06, black)
      for (let j = -2; j <= 2; j++) {
        base.add(a + j * 0.034, 7.57, 0.65, 1.42, 0.19, 0.15, i % 2 ? copper : steel)
        detail.add(a + j * 0.034, 7.53, 0.735, 1.26, 0.045, 0.02, i % 2 ? 0xf8a05a : silver)
      }
      for (const sign of [-1, 1]) {
        base.add(a + sign * 0.106, 7.9, 0.56, 3.15, 0.136, 0.37, steel)
        detail.add(a + sign * 0.106, 7.9, 0.76, 2.85, 0.052, 0.045, silver)
        base.add(a + sign * 0.093, 5.89, -0.29, 1.3, 0.089, 0.22, silver)
        detail.add(a + sign * 0.082, 6.73, 0.63, 0.123, 0.123, 0.13, silver, 'bolt')
      }
      base.add(a, 5.86, -0.44, 1.09, 0.77, 0.41, black)
      base.add(a, 5.86, -0.205, 0.98, 0.59, 0.09, steel)
      base.add(a, 5.86, -0.14, 0.91, 0.45, 0.05, black)
      base.lamp(a, 5.86, -0.086, 0.81, 0.106, i % 3 ? ice : orange)
      base.lamp(a, 8.51, 0.92, 0.075, 1.21, i % 2 ? orange : blue)
    }
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6
      arms.add(a, 6.73, 0.55, 4.06, 0.77, 0.65, black)
      arms.add(a, 6.64, 0.88, 3.84, 0.51, 0.06, steel)
      arms.add(a, 6.6, 0.94, 3.81, 0.38, 0.07, black)
      arms.lamp(a, 6.43, 1, 3.28, 0.071, orange)
      for (let j = 0; j < 7; j++) {
        arms.add(a, 4.1 + j * 0.14, 0.55, 0.095, 0.41 + j * 0.046, 0.51, j % 2 ? steel : copper)
      }
      arms.lamp(a, 4.02, 0.58, 0.07, 0.48, ice)
      for (const s of [-1, 1]) arms.add(a + s * 0.052, 6.75, 0.97, 3.48, 0.055, 0.15, silver)
    }
    base.build(this.barrel, this.metal)
    mag.build(this.iris, this.metal)
    arms.build(this.injectors, this.metal)
    detail.build(this.extra, this.metal)
    this.extra.add(viewport())
  }
  update(e: Engine, t: number) {
    const idle = e.phase === 'idle'
    const f = idle ? 0.45 + 0.22 * Math.sin(t * 0.8) : e.angle(1) / 180
    this.metal.uniforms.flux.value = idle ? 0.48 : e.angle(0) / 180
    this.metal.uniforms.tint.value.setHex(idle ? blue : e.data.tint)
    const clamp =
      e.phase === 'field' || e.phase === 'rescue' || e.phase === 'fusion' ? Math.exp(-e.age / 94) : 0
    this.iris.scale.setScalar(1.05 - 0.155 * f - 0.055 * clamp)
    this.barrel.rotation.z = this.extra.rotation.z = 0.007 * Math.sin(t * 0.52)
    this.iris.rotation.z = 0.045 * Math.sin(t * 0.37) + f * 0.13
    this.injectors.scale.setScalar(
      0.97 - 0.07 * clamp - (e.phase === 'load' ? 0.15 * Math.sin((e.age / 800) * Math.PI) : 0),
    )
    this.aura.material.uniforms.power.value = 0.23 + 0.12 * Math.sin(t * 1.5) + f * 0.15
    this.alert.visible = e.phase === 'rescue' || e.phase === 'failure'
    this.alert.material.uniforms.power.value = 0.5 + 0.46 * Math.cos(e.age * 0.012)
  }
}
