import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3, Matrix4 } from 'three'
import { Particles } from '../src/particles.ts'
import { Effects } from '../src/shaders/effects.ts'
import { Engine, FUSION_RATE } from '../src/engine.ts'
import { stages } from '../src/elements.ts'
import { bore, deposits, EventLight, impactTime, pitch, sector } from '../src/event.ts'

test('neutral tracks reach separate, exposed sensor tiles before the next load', () => {
  const tiles = new Set()
  for (const { column, row, end, arrival } of deposits) {
    assert.ok(Math.abs(column) <= 10 && row >= 25 && row <= 57)
    assert.notEqual(row % 4, 1, 'a structural rail covers this row')
    assert.ok(Math.abs(end.x - column * pitch) < 1e-6)
    assert.ok(Math.abs(end.y - bore * Math.cos(row * sector)) < 1e-6)
    assert.ok(Math.abs(end.z - bore * Math.sin(row * sector)) < 1e-6)
    assert.ok(arrival > 0 && arrival < 1650 - impactTime(0))
    tiles.add(column + ',' + row)
  }
  assert.equal(tiles.size, deposits.length)
})

test('detector pulses start at impact, follow the three alpha emissions and clear on exit', () => {
  const e = new Engine()
  const light = new EventLight()
  for (const [i, stage] of stages.entries()) {
    e.stage = i
    e.phase = 'fusion'
    const sample = post => {
      e.age = (impactTime(i) + post) / FUSION_RATE
      light.update(e, e.age / 1000)
    }
    sample(-1)
    assert.equal(light.flash, 0)
    assert.equal(light.compression > 0, stage.symbol === 'Fe')
    sample(0)
    assert.equal(light.flash, 1)
    assert.equal(light.compression, 0)
    sample(800)
    assert.ok(light.flash < 0.02)
    if (stage.symbol === 'Og') {
      for (const t of [1320, 1685, 2050]) {
        sample(t)
        assert.ok(light.flash > 0.6)
      }
      sample(2415)
      assert.ok(light.flash < 0.02)
    }
    e.phase = 'load'
    e.age = 0
    light.update(e, 0)
    assert.ok(light.post < 0)
    assert.equal(light.flash, 0)
  }
})

test('Carbon nucleons stay tangent through expansion and rotation', () => {
  const e = new Engine(), light = new EventLight(), particles = new Particles(new Scene())
  e.stage = 2
  e.phase = 'fusion'
  for (const post of [0, 100, 320, 900]) {
    e.age = (impactTime(2) + post) / FUSION_RATE
    light.update(e, e.sceneAge / 1000)
    particles.update(e, e.sceneAge / 1000, light)
    assert.equal(particles.balls.count, 12)
    const centres = []
    const matrix = new Matrix4()
    for (let i = 0; i < particles.balls.count; i++) {
      particles.balls.getMatrixAt(i, matrix)
      centres.push(new Vector3().setFromMatrixPosition(matrix))
    }
    const diameter = 2 * new Vector3().setFromMatrixScale(matrix).x
    for (const c of centres) {
      const nearest = Math.min(...centres.filter(p => p !== c).map(p => c.distanceTo(p)))
      assert.ok(Math.abs(nearest - diameter) < 1e-6)
    }
  }
})

test('Triple-Alpha streams track the three inputs, then only the remaining helium', () => {
  const e = new Engine(), light = new EventLight(), scene = new Scene()
  const particles = new Particles(scene), effects = new Effects(scene)
  e.stage = 2
  e.phase = 'fusion'
  for (const [age, count] of [[0, 3], [655, 3], [780, 1], [1160, 1], [1384, 1], [1420, 0]]) {
    e.age = age
    const t = e.sceneAge / 1000
    light.update(e, t)
    particles.update(e, t, light)
    effects.update(e, t, light, particles.flares)
    if (count > 0) {
      // Bound the deformed nuclei by their largest semi-axis. Distinct
      // incoming clusters should never pass through one another.
      const bounds = []
      const matrix = new Matrix4()
      for (let i = 0; i < particles.balls.count; i++) {
        particles.balls.getMatrixAt(i, matrix)
        const centre = new Vector3().setFromMatrixPosition(matrix)
        const radius = matrix.getMaxScaleOnAxis()
        const cluster = count === 3 ? Math.floor(i / 4) : Number(i >= 8)
        for (const other of bounds) {
          if (other.cluster !== cluster) assert.ok(centre.distanceTo(other.centre) >= radius + other.radius)
        }
        bounds.push({ cluster, centre, radius })
      }
    }
    assert.equal(effects.beam.visible, false)
    assert.equal(effects.feeds.filter(feed => feed.visible).length, count)
    effects.feeds.forEach((feed, i) => {
      if (!feed.visible) return
      const end = feed.localToWorld(new Vector3(1, 0, 0))
      const target = particles.flares[i].position
      assert.ok(Math.hypot(end.x - target.x, end.y - target.y) < 1e-6)
    })
  }
})

test('Og inputs have equal nucleon radii and stay separate through approach', () => {
  const e = new Engine(), light = new EventLight(), particles = new Particles(new Scene())
  e.stage = 9
  e.phase = 'fusion'
  const matrix = new Matrix4()
  for (const ms of [0, 215, 430, 645, 800, 859]) {
    e.age = ms / FUSION_RATE
    light.update(e, ms / 1000)
    particles.update(e, ms / 1000, light)
    assert.equal(particles.balls.count, 297)
    const centres = []
    particles.balls.getMatrixAt(0, matrix)
    const radius = matrix.getMaxScaleOnAxis()
    for (let i = 0; i < particles.balls.count; i++) {
      particles.balls.getMatrixAt(i, matrix)
      assert.ok(Math.abs(matrix.getMaxScaleOnAxis() - radius) < 1e-6)
      const centre = new Vector3().setFromMatrixPosition(matrix)
      if (i < 249) centres.push(centre)
      else assert.ok(centres.every(c => c.distanceTo(centre) >= 2 * radius))
    }
  }
})

test('Silicon alpha clears the product but stays in the chamber after the flash', () => {
  const e = new Engine(), light = new EventLight(), particles = new Particles(new Scene())
  e.stage = 4
  e.phase = 'fusion'
  const matrix = new Matrix4()
  let previous = 1.4
  for (const post of [350, 500, 700]) {
    e.age = (impactTime(4) + post) / FUSION_RATE
    light.update(e, post / 1000)
    particles.update(e, post / 1000, light)
    assert.equal(particles.balls.count, 32)
    const centre = new Vector3()
    for (let i = 28; i < 32; i++) {
      particles.balls.getMatrixAt(i, matrix)
      centre.add(new Vector3().setFromMatrixPosition(matrix))
    }
    const distance = centre.divideScalar(4).length()
    assert.ok(distance > previous && distance < bore)
    previous = distance
  }
})
