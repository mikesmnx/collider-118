import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Engine, hitWindow, measure, pulse, GRACE } from '../src/engine.ts'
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
function completeStage(e) {
  hit(e)
  hit(e)
  assert.equal(e.phase, 'fusion')
  e.advance(e.duration + 800)
}
function playTo(stage) {
  const e = start()
  for (let i = 0; i < stage; i++) completeStage(e)
  return e
}
function retry(e, expected) {
  assert.equal(e.phase, 'failure')
  const { elapsed, resonances } = e
  e.advance(1100)
  assert.equal(e.phase, 'over')
  assert.equal(e.retryStage, expected)
  e.press()
  e.press() // Ignore extra input during loading.
  assert.equal(e.elapsed, elapsed)
  assert.equal(e.resonances, resonances)
  assert.equal(e.stage, expected)
  assert.equal(e.reached, expected)
  assert.deepEqual(e.locks, [null, null])
  e.advance(800)
  assert.equal(e.phase, 'energy')
}
test('double misses set back two stages, stopping at Hydrogen', () => {
  for (const [stage, expected] of [0, 0, 0, 1, 2, 3, 4, 5, 6, 7].entries()) {
    const e = playTo(stage)
    e.press()
    e.press()
    retry(e, expected)
  }
})
test('each failed retry counts from the current stage and Restart clears the run', () => {
  const e = playTo(6)
  for (const stage of [4, 2]) {
    e.press()
    e.press()
    retry(e, stage)
  }
  completeStage(e)
  assert.equal(e.data.symbol, 'O')
  e.restart()
  assert.equal(e.stage, 0)
  assert.equal(e.reached, 0)
  assert.equal(e.resonances, 0)
  assert.equal(e.elapsed, 0)
})
test('Gold rescue succeeds normally or retries from Silicon after a miss or timeout', () => {
  for (const gauge of [0, 1]) {
    for (const result of ['hit', 'miss', 'timeout']) {
      const e = playTo(6)
      for (const i of [0, 1]) i === gauge ? e.press() : hit(e)
      assert.equal(e.phase, 'rescue')
      assert.equal(e.data.symbol, 'Au')
      if (result === 'hit') {
        hit(e)
        assert.equal(e.phase, 'fusion')
        e.advance(e.duration + 800)
        assert.equal(e.data.symbol, 'U')
      } else {
        if (result === 'timeout') e.advance(e.sweep)
        else e.press()
        retry(e, 4)
        completeStage(e)
        assert.equal(e.data.symbol, 'Fe')
      }
    }
  }
})
test('both Og green arcs cover a frame at 30 and 60 FPS and stay shorter than Cf', () => {
  const [cf, og] = stages.slice(-2)
  for (const i of [0, 1]) {
    for (const factor of [1, 1.15]) {
      const sweep = og.sweep * factor
      const { start, end } = hitWindow(sweep, og.targets[i], og.width)
      const previous = hitWindow(cf.sweep * factor, cf.targets[i], cf.width)
      assert.ok(end - start < previous.end - previous.start)
      const lo = pulse(start, sweep), hi = pulse(end, sweep)
      for (const fps of [30, 60]) {
        const frame = 1000 / fps
        assert.ok(end - start > frame)
        for (let offset = 0; offset < frame; offset += 0.5) {
          for (const direction of [1, -1]) {
            const t = direction === 1 ? start + offset : 2 * sweep - end + offset
            const angle = pulse(t, sweep)
            assert.ok(angle >= lo - 1e-9 && angle <= hi + 1e-9)
            assert.ok(measure(t + 0.001, sweep, og.targets[i], og.width).hit)
          }
        }
      }
    }
  }
})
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
test('half-speed reactions preserve run times and return to normal speed across a frame boundary', () => {
  for (const [stage, duration] of [[0, 3300], [2, 3900], [9, 6600]]) {
    const e = playTo(stage)
    hit(e)
    hit(e)
    const before = e.elapsed
    assert.equal(e.duration, duration)
    assert.equal(e.advance(duration - 20), duration / 2 - 10)
    assert.equal(e.sceneAge, duration / 2 - 10)
    assert.equal(e.phase, 'fusion')
    assert.equal(e.advance(50), 40)
    assert.equal(e.phase, stage === 9 ? 'won' : 'load')
    assert.equal(e.age, 30)
    assert.equal(e.sceneAge, 30)
    assert.ok(Math.abs(e.elapsed - before - (stage === 9 ? 0 : duration / 2 + 30)) < 1e-6)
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

test('double resonance needs two gold locks together, not a rescue or a previous attempt', () => {
  const e = start()
  hit(e)
  assert.equal(e.resonances, 1)
  assert.equal(e.doubleResonance, false)
  e.press()
  hit(e)
  assert.equal(e.phase, 'fusion')
  assert.equal(e.resonances, 2)
  assert.equal(e.doubleResonance, false)
  e.advance(e.duration + 800)
  hit(e)
  hit(e)
  assert.equal(e.doubleResonance, true)
  assert.equal(e.resonances, 4)
  e.advance(e.duration)
  assert.equal(e.doubleResonance, false)
})

test('repeating stages after a two-stage rollback never awards the same gold twice', () => {
  const e = playTo(6)
  hit(e)
  e.press()
  e.press()
  retry(e, 4)
  assert.equal(e.resonances, 13)
  completeStage(e)
  completeStage(e)
  assert.equal(e.resonances, 13)
  for (let i = 6; i < 10; i++) completeStage(e)
  assert.equal(e.phase, 'won')
  assert.equal(e.resonances, 20)
  e.press()
  assert.equal(e.resonances, 0)
})

test('practice and watch stay on an unlocked element without touching a pending retry', () => {
  const run = playTo(5)
  assert.equal(run.practiceElement(0, 5), null)
  run.press()
  run.press()
  run.advance(run.duration)
  assert.equal(run.phase, 'over')
  const before = structuredClone({ ...run })
  assert.equal(run.practiceElement(5, 5), null)
  const session = run.practiceElement(4, 5)
  session.advance(800)
  session.press()
  session.press()
  session.advance(session.duration)
  session.press()
  assert.equal(session.stage, 4)
  session.advance(800)
  hit(session)
  hit(session)
  assert.ok(session.doubleResonance)
  session.advance(session.duration)
  assert.equal(session.phase, 'won')
  session.watch()
  assert.equal(session.phase, 'fusion')
  assert.equal(session.doubleResonance, false)
  session.advance(session.duration)
  assert.equal(session.stage, 4)
  assert.equal(session.elapsed, 0)
  assert.equal(session.resonances, 0)
  assert.equal(session.reached, 0)
  assert.deepEqual({ ...run }, before)
  run.press()
  assert.equal(run.stage, 3)
})
