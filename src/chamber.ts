import * as T from 'three'
import { casing } from './shaders/light'
import { bore, deposits, pitch, sector, seed, tau, type EventLight } from './event'

const graphite = 0x262c34, iron = 0x49515b, alloy = 0x88939c, dark = 0x101419, winding = 0x775748
const shapes = {
  box: new T.BoxGeometry(),
  pipe: new T.CylinderGeometry(1, 1, 1, 64).rotateZ(Math.PI / 2),
  cable: new T.CylinderGeometry(1, 1, 1, 8).rotateZ(Math.PI / 2),
  ring: new T.TorusGeometry(1, 0.016, 6, 96).rotateY(Math.PI / 2),
  hoop: new T.TorusGeometry(1, 0.019, 6, 60, Math.PI).rotateY(Math.PI / 2).rotateX(-Math.PI / 2),
}
type Shape = keyof typeof shapes
type Piece = { matrix: T.Matrix4; color: T.Color }
class Parts {
  sets = new Map<Shape, Piece[]>()
  add(x: number, r: number, a: number, dx: number, dy: number, dz: number, color: number, shape: Shape = 'box') {
    const m = new T.Matrix4().makeRotationX(a)
    m.scale(new T.Vector3(dx, dy, dz))
    m.setPosition(x, r * Math.cos(a), r * Math.sin(a))
    if (!this.sets.has(shape)) this.sets.set(shape, [])
    this.sets.get(shape)!.push({ matrix: m, color: new T.Color(color) })
  }
  pipe(x: number, length: number, radius: number, color: number) {
    this.add(x, 0, 0, length, radius, radius, color, 'pipe')
  }
  build(root: T.Object3D, material: T.Material) {
    for (const [shape, parts] of this.sets) {
      const mesh = new T.InstancedMesh(shapes[shape], material, parts.length)
      parts.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, color)
      })
      root.add(mesh)
    }
  }
}

export class Chamber {
  extra = new T.Group()
  private metal = casing()
  private cells = new T.InstancedMesh(new T.BoxGeometry(), this.metal, 33 * 21)
  private hits: { index: number; arrival: number; strength: number; base: T.Color; color: T.Color }[] = []
  private energized = false
  private response = new T.Color()

  constructor(scene: T.Scene) {
    const shell = new Parts(), detail = new Parts(), lights = new Parts()
    scene.add(this.extra, this.cells)
    const cell = new T.Object3D()
    let index = 0
    // Open the instrument on the camera side to expose the segmented barrel.
    for (let row = 25; row <= 57; row++) {
      const a = row * sector
      shell.add(0, 3.99, a, 11, 0.51, 0.46, dark)
      for (let col = -10; col <= 10; col++) {
        const radius = bore + 0.135
        cell.position.set(col * pitch, radius * Math.cos(a), radius * Math.sin(a))
        cell.rotation.x = a
        cell.scale.set(pitch - 0.024, 0.27, 0.358)
        cell.updateMatrix()
        this.cells.setMatrixAt(index, cell.matrix)
        const base = new T.Color(row % 5 === 0 ? iron : graphite).multiplyScalar(0.39 + 0.61 * seed(index))
        this.cells.setColorAt(index, base)
        for (const hit of deposits) {
          const d = Math.abs(hit.row - row) + Math.abs(hit.column - col)
          if (d <= 1) this.hits.push({
            index, arrival: hit.arrival + d * 34, strength: d ? 0.06 + 0.14 * seed(index + 41) : 1, base,
            color: new T.Color(hit.neutron ? 0x249cff : 0xff971a),
          })
        }
        index++
      }
      if (row % 4 === 1) {
        shell.add(0, 3.32, a, 9.8, 0.16, 0.19, iron)
        detail.add(0, 3.23, a, 9.6, 0.024, 0.13, dark)
        for (const side of [-1, 1]) {
          detail.add(0, 3.22, a + side * 0.024, 10, 0.022, 0.022, alloy, 'cable')
          lights.add(side * 3.62, 3.19, a, 0.66, 0.015, 0.035, 0x9babb4)
        }
      }
    }
    // Recessed service rails and superconducting windings around the cutaway.
    for (const side of [-1, 1]) {
      for (const x of [1.95, 3.96]) {
        shell.add(x * side, 0, 0, 2, 3.27, 3.27, graphite, 'hoop')
        for (let i = 0; i < 6; i++)
          detail.add(side * (x + 0.12 + i * 0.042), 0, 0, 0.29, 3.26, 3.26,
            i === 5 ? alloy : winding, 'hoop')
      }
      // Annular endcaps, radial ribs and repeating readout cassettes.
      for (let i = 0; i < 64; i++) {
        const a = tau * i / 64
        if (side > 0 && i > 0 && i < 32) continue
        shell.add(side * 5.38, 4.25, a, 1.48, 6.45, 0.41, i % 2 ? graphite : iron)
        shell.add(side * 4.57, 2.45, a, 0.32, 1.97, 0.198, i % 4 ? iron : graphite)
        shell.add(side * 4.51, 4.42, a, 0.7, 1.64, 0.36, graphite)
        detail.add(side * 4.12, 4.42, a, 0.11, 1.51, 0.315, dark)
        detail.add(side * 4.03, 4.43, a, 0.09, 1.31, 0.08, iron)
        detail.add(side * 4.37, 2.5, a, 0.1, 1.7, 0.045, alloy)
        if (i % 4 === 0) {
          shell.add(side * 4.12, 4.08, a, 0.54, 4.4, 0.24, iron)
          detail.add(side * 3.83, 4.1, a, 0.04, 4.1, 0.16, dark)
          for (const r of [2.26, 3.74, 4.91])
            detail.add(side * 3.8, r, a, 0.083, 0.062, 0.062, alloy, 'cable')
          lights.add(side * 3.79, 3.01, a, 0.021, 0.61, 0.038, 0xb9cbd3)
        }
      }
      for (const r of [1.62, 1.73, 2.06, 3.42, 3.54, 4.02, 5.13, 5.27, 6.2]) {
        shell.add(side * (r > 3.6 ? 4.02 : 4.31), 0, 0, 4.6, r, r, alloy, side > 0 ? 'hoop' : 'ring')
      }
      // Stepped vacuum flanges around the beam axis, with individual bolts.
      for (const [x, length, r, color] of [
        [6.9, 5.2, 1.77, graphite], [4.5, 0.48, 1.61, iron], [4.21, 0.12, 1.45, alloy],
        [4, 0.44, 1.31, dark], [3.75, 0.13, 1.4, iron], [3.57, 0.31, 1.14, graphite],
        [3.27, 0.31, 0.92, dark], [3.09, 0.08, 0.96, alloy], [2.92, 0.28, 0.78, iron],
        [2.74, 0.1, 0.82, graphite], [2.6, 0.27, 0.57, alloy], [2.43, 0.14, 0.5, dark],
      ]) shell.pipe(x * side, length, r, color)
      for (let i = 0; i < 15; i++) {
        detail.pipe(side * (3.17 + i * 0.042), 0.024, i < 6 ? 1 : 1.17, i < 6 ? winding : iron)
      }
      for (let i = 0; i < 32; i++) {
        const a = i * tau / 32
        shell.add(side * 3.66, 1.29, a, 0.085, 0.05, 0.05, alloy, 'cable')
        detail.add(side * 2.674, 0.735, a, 0.062, 0.032, 0.032, alloy, 'cable')
        if (i % 4 === 0) {
          if (side > 0 && i > 0 && i < 16) continue
          shell.add(side * 5.76, 1.81, a, 5.1, 0.28, 0.32, iron)
          detail.add(side * 5.72, 1.97, a, 5, 0.05, 0.19, dark)
          lights.add(side * 4.66, 2.003, a, 1.52, 0.013, 0.033, 0xbacee1)
          for (let j = 0; j < 5; j++)
            detail.add(side * 5.85, 1.83, a + 0.18 + j * 0.073, 4.9, 0.052, 0.052,
              j < 3 ? graphite : winding, 'cable')
        }
      }
      for (const [x, r] of [[2.34, 0.4],[2.67, 0.64],[3.046, 0.877]]) {
        lights.add(side * x, 0, 0, 0.82, r, r, 0xa2eaff, 'ring')
      }
      // Junctions and service lines on the outside of the vacuum jacket.
      for (let j = 0; j < 12; j++) {
        const a = j * tau / 12
        detail.add(side * 4.65, 1.81, a, 0.43, 0.19, 0.22, iron)
        detail.add(side * 4.65, 1.91, a, 0.32, 0.04, 0.14, dark)
        for (const offset of [-0.025, 0.025])
          detail.add(side * 6.95, 1.804, a + offset, 4.24, 0.032, 0.032, graphite, 'cable')
      }
      for (let i = 0; i < 9; i++) shell.pipe(side * (4.12 + i * 0.57), 0.1, 1.86, iron)
    }
    shell.build(scene, this.metal)
    detail.build(this.extra, this.metal)
    lights.build(scene, new T.MeshBasicMaterial({toneMapped: false}))
  }

  update(event: EventLight, doubleResonance: boolean) {
    this.metal.uniforms.tint.value.copy(event.tint)
    this.metal.uniforms.flux.value = event.intensity
    this.metal.uniforms.flash.value = event.flash
    // Let the reflection reach the nearest flanges with the first sensor hits.
    const radius = event.post > 0 && event.post < 850 ? event.post * 0.015 : 0
    this.metal.uniforms.wave.value.set(radius, doubleResonance ? 1 : 0)
    if (!this.energized && event.post < 0) return
    this.energized = event.post >= 0
    for (const hit of this.hits) {
      const age = event.post - hit.arrival
      const power = age < 0 ? 0 : hit.strength * Math.exp(-age / 420)
      this.cells.setColorAt(hit.index, this.response.copy(hit.color).multiplyScalar(power * 7).add(hit.base))
    }
    this.cells.instanceColor!.needsUpdate = true
  }
}
