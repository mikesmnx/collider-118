import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Engine, measure, pulse, GRACE } from '../src/engine.ts'
import { stages } from '../src/elements.ts'
const timeAt = (a, s) => (Math.acos(1 - a / 90) * s) / Math.PI
function hit(e) {
  e.advance(timeAt(e.data.targets[e.active], e.sweep))
  e.press()
}
function start() {
  const e = new Engine()
  e.press()
  e.advance(800)
  return e
}
test('load ignores input, preserves frame remainder, and restarts cleanly', () => {
  const e = new Engine()
  e.press()
  e.advance(540)
  e.press()
  e.advance(300)
  assert.equal(e.phase, 'energy')
  assert.equal(e.age, 40)
  e.press()
  e.restart()
  assert.equal(e.elapsed, 0)
  assert.deepEqual(e.locks, [null, null])
})
test('grace is measured in time in both directions for every target', () => {
  for (const s of stages)
    for (const center of s.targets) {
      const read = (ms) => measure(ms, s.sweep, center, s.width)
      for (const dir of [-1, 1]) {
        const boundary = timeAt(center + (dir * s.width) / 2, s.sweep)
        for (const [delta, expected] of [
          [GRACE - 0.001, true],
          [GRACE + 0.001, false],
        ]) {
          const t = boundary + dir * delta
          assert.equal(read(t).hit, expected)
          assert.equal(read(s.sweep * 2 - t).hit, expected)
        }
      }
      assert.equal(pulse(s.sweep, s.sweep), 180)
      assert.equal(read(timeAt(center, s.sweep)).perfect, true)
    }
})
test('perfect ten-stage run ends at Og and replay starts with H', () => {
  const e = start()
  for (let i = 0; i < 10; i++) {
    assert.equal(e.stage, i)
    assert.equal(e.phase, 'energy')
    hit(e)
    assert.equal(e.phase, 'field')
    hit(e)
    assert.equal(e.phase, 'fusion')
    assert.equal(e.reached, i + 1)
    e.advance(e.duration + (i === 9 ? 0 : 800))
  }
  assert.equal(e.phase, 'won')
  assert.equal(e.resonances, 20)
  const time = e.elapsed
  e.advance(2000)
  assert.equal(e.elapsed, time)
  e.press()
  assert.equal(e.data.symbol, 'H')
  assert.equal(e.reached, 0)
})
for (const i of [0, 1]) {
  test('retry gauge ' + i + ' alone, keep the good reading, one rescue sweep', () => {
    for (const result of ['hit', 'miss', 'timeout']) {
      const e = start()
      if (i === 0) {
        e.press()
        hit(e)
      } else {
        hit(e)
        e.press()
      }
      assert.equal(e.active, i)
      assert.equal(e.phase, 'rescue')
      assert.equal(e.locks[1 - i].perfect, true)
      if (result === 'hit') {
        hit(e)
        assert.equal(e.phase, 'fusion')
      } else {
        if (result === 'miss') e.press()
        else e.advance(e.sweep)
        assert.equal(e.phase, 'failure')
        assert.equal(e.fault, i === 1 ? 'quench' : result === 'miss' ? 'repulsion' : 'shatter')
      }
    }
  })
}
test('double miss skips rescue, locks controls for 1.1s, then accepts replay', () => {
  for (const high of [true, false]) {
    const e = start()
    if (high) e.advance(e.sweep)
    e.press()
    e.press()
    assert.equal(e.fault, high ? 'shatter' : 'repulsion')
    e.advance(1099)
    e.press()
    assert.equal(e.phase, 'failure')
    e.advance(1)
    assert.equal(e.phase, 'over')
    e.press()
    assert.equal(e.phase, 'load')
  }
})
