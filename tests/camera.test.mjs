import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { ColliderCamera } from '../src/camera.ts'
import { Engine, FUSION_RATE } from '../src/engine.ts'
import { stages } from '../src/elements.ts'
import { impactTime } from '../src/event.ts'

function frame(camera, e, reduced = false) {
  camera.update(e, e.sceneAge / 1000, reduced)
  camera.updateMatrixWorld()
  return camera.position.clone()
}

test('every shot reaches the collision, keeps it centered and settles before the next stage', () => {
  for (const aspect of [320 / 568, 0.75, 16 / 9]) {
    const camera = new ColliderCamera()
    camera.aspect = aspect
    for (const [i, stage] of stages.entries()) {
      const e = new Engine().practiceElement(i, stages.length)
      e.advance(800)
      const start = frame(camera, e)
      const origin = new Vector3().project(camera)
      e.watch()
      camera.transition()
      assert.deepEqual(frame(camera, e), start)
      e.advance(impactTime(i) / FUSION_RATE)
      const close = frame(camera, e)
      assert.ok(close.length() < start.length() * 0.8, stage.symbol)
      const center = new Vector3().project(camera)
      assert.ok(Math.hypot(center.x, center.y) < 1e-6)
      e.advance(600)
      const wide = frame(camera, e)
      assert.ok(wide.length() > close.length())
      assert.ok(wide.angleTo(close) > 0.04, 'orbit continues past ' + stage.symbol + ' contact')
      e.advance(e.duration - e.age - 1)
      assert.ok(frame(camera, e).distanceTo(start) < 0.0001)
      assert.ok(new Vector3().project(camera).distanceTo(origin) < 1e-6)
    }
  }
})

test('Watch preserves the lock view, and restarting during an orbit eases out during load', () => {
  const e = new Engine().practiceElement(9, stages.length)
  const camera = new ColliderCamera()
  e.advance(800)
  const start = frame(camera, e)
  e.press()
  camera.transition()
  e.advance(220)
  const locked = frame(camera, e)
  e.watch()
  camera.transition()
  assert.ok(locked.length() < start.length())
  assert.deepEqual(frame(camera, e), locked)
  e.advance(2160)
  const shot = frame(camera, e)
  e.restart()
  camera.transition()
  assert.deepEqual(frame(camera, e), shot)
  e.advance(800)
  assert.deepEqual(frame(camera, e), start)
})

test('exiting Watch eases from the last shot to the live campaign pose', () => {
  for (const phase of ['idle', 'over', 'won']) {
    const campaign = new Engine()
    campaign.phase = phase
    campaign.advance(8000)
    const e = campaign.practiceElement(9, stages.length)
    const camera = new ColliderCamera()
    const target = new ColliderCamera()
    camera.aspect = target.aspect = 390 / 844
    e.watch()
    e.advance(impactTime(9) / FUSION_RATE)
    const shot = frame(camera, e)
    const projection = camera.projectionMatrix.clone()
    camera.transition(12)
    camera.update(campaign, 12, false)
    assert.deepEqual(camera.position, shot)
    assert.deepEqual(camera.projectionMatrix, projection)
    camera.update(campaign, 12.275, false)
    target.update(campaign, 12.6, false)
    assert.ok(camera.position.length() > shot.length())
    assert.ok(camera.position.length() < target.position.length())
    assert.ok(camera.view.offsetY > 0 && camera.view.offsetY < target.view.offsetY)
    camera.update(campaign, 12.6, false)
    assert.deepEqual(camera.position, target.position)
    assert.deepEqual(camera.projectionMatrix, target.projectionMatrix)
  }
})

test('reduced motion holds position and projection through locks, impact and decay', () => {
  const e = new Engine().practiceElement(9, stages.length)
  const camera = new ColliderCamera()
  const start = frame(camera, e, true)
  const projection = camera.projectionMatrix.clone()
  e.advance(800)
  e.press()
  camera.transition()
  e.advance(400)
  assert.deepEqual(frame(camera, e, true), start)
  e.watch()
  camera.transition()
  while (!e.final) {
    e.advance(100)
    assert.deepEqual(frame(camera, e, true), start)
    assert.deepEqual(camera.projectionMatrix, projection)
  }
})
