import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { stages } from '../src/elements.ts'
import { fusionDuration, hitWindow, pulse } from '../src/engine.ts'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const offline = new URL('../Collider-118.html', import.meta.url).href

async function checkDeck(page, instruction, perfect = false) {
  const layout = await page.evaluate(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect()
    const prompt = rect('#instruction'), hub = rect('.hub'), hint = rect('#hint')
    const resonance = rect('#resonance')
    const warning = rect('#energy-miss')
    const fusion = document.body.dataset.phase === 'fusion'
    const clear = fusion
      ? prompt.top > 0.7 * innerHeight && prompt.bottom <= innerHeight &&
        prompt.left >= 0 && prompt.right <= innerWidth
      : prompt.bottom + 4 <= hub.top
    return {
      viewport: innerWidth + '×' + innerHeight,
      instruction: document.querySelector('#instruction').textContent,
      promptVisible: prompt.height > 0 && prompt.top > 0 && clear,
      hintVisible: hint.height > 0 && hint.top > hub.bottom && hint.bottom <= innerHeight,
      resonance: resonance.height > 0 && resonance.bottom <= prompt.top + 1,
      phase: document.body.dataset.phase,
      hintHidden: document.querySelector('#hint').hidden,
      missed: !!document.querySelector('[data-phase="field"] #energy.miss'),
      warning: warning.height > 0 && warning.bottom <= prompt.top + 1,
      enabled: !document.querySelector('#trigger').disabled,
    }
  })
  assert.equal(layout.instruction, instruction)
  assert.ok(layout.promptVisible, instruction + ' obscured at ' + layout.viewport)
  const waiting = ['load', 'fusion'].includes(layout.phase)
  assert.equal(layout.hintHidden, waiting)
  if (!waiting) assert.ok(layout.hintVisible, 'Input hint clipped at ' + layout.viewport)
  assert.equal(layout.resonance, perfect, 'Resonance at ' + layout.viewport)
  assert.equal(layout.warning, layout.missed, 'Energy warning at ' + layout.viewport)
  assert.equal(layout.enabled, !waiting)
}

async function checkPhone() {
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  })
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  const phase = name => page.locator('body[data-phase="' + name + '"]').waitFor({ state: 'attached' })
  await page.goto(offline)
  await page.locator('#quality').tap()
  await page.locator('#trigger').tap()
  await phase('energy')
  for (const [width, height] of [[320, 568], [568, 320], [390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height })
    await checkDeck(page, 'Lock energy')
    const problems = await page.evaluate(() => {
      const failures = []
      for (const el of document.querySelectorAll('nav button, #trigger, #progress, .dial')) {
        const r = el.getBoundingClientRect()
        if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)
          failures.push(el.id + ' outside viewport')
        if (el.matches('button') && !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
          failures.push(el.id + ' blocked')
      }
      return failures
    })
    assert.deepEqual(problems, [], width + 'x' + height + ' ' + problems.join(', '))
    if (process.env.CAPTURE) await page.screenshot({ path: '.check/phone-' + width + '.png' })
    await page.locator('#help').tap()
    assert.ok(await page.locator('dialog').evaluate(el => el.open && el.scrollWidth <= el.clientWidth))
    const formulas = width === 320 || width === 390
    await page.locator(formulas ? '#show-formula' : '#show-text').tap()
    assert.ok((await page.innerText('#fact')).includes(formulas ? stages[0].equation : stages[0].fact))
    assert.equal(await page.textContent('#reaction-text'), formulas ? stages[0].equation : stages[0].reaction)
    assert.ok(await page.locator('#resume').evaluate(el =>
      el.getBoundingClientRect().bottom <= el.closest('dialog').getBoundingClientRect().bottom,
    ), 'Resume button clipped at ' + width + 'x' + height)
    if (process.env.CAPTURE) await page.screenshot({ path: '.check/help-' + width + '.png' })
    await page.locator('#resume').tap()
    await page.locator('dialog').waitFor({ state: 'hidden' })
  }
  await page.locator('#trigger').tap()
  await phase('field')
  await page.locator('#reset').tap()
  await phase('energy')
  assert.deepEqual(errors, [])
  await page.close()
  console.log('Chrome passed mobile touch, rotation, help, resume, lock and restart.')
}

async function checkArc(page, s, gauge, sweep = s.sweep) {
  const { start, end } = hitWindow(sweep, s.targets[gauge], s.width)
  const angles = await page.locator('.live .zone').evaluate(path =>
    [0, path.getTotalLength()].map(length => {
      const { x, y } = path.getPointAtLength(length)
      return Math.atan2(115 - y, 120 - x) * 180 / Math.PI
    }),
  )
  assert.ok(Math.abs(angles[0] - pulse(start, sweep)) < 0.01)
  assert.ok(Math.abs(angles[1] - pulse(end, sweep)) < 0.01)
}

try {
  const context = await browser.newContext({ viewport: { width: 936, height: 585 }, hasTouch: true })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  // Drive the real rendering loop with a deterministic clock in the test page.
  await context.addInitScript(() => {
    let now = 0,
      frame
    performance.now = () => now
    window.requestAnimationFrame = (f) => {
      frame = f
      return 1
    }
    window.step = (dt) => {
      now += dt
      frame(now)
      return document.body.dataset.phase
    }
  })
  const older = await context.newPage()
  older.on('pageerror', err => errors.push(err.message))
  await older.goto(offline)
  await page.bringToFront()
  await page.goto(offline)
  const step = async (dt, expected) => {
    const phase = await page.evaluate((dt) => window.step(dt), dt)
    if (expected) assert.equal(phase, expected)
  }
  const key = async () => page.keyboard.press('Space')
  const tap = async () => page.locator('#trigger').tap()
  const click = async (id) => page.locator('#' + id).evaluate((el) => el.click())
  const resume = async () => {
    // The dialog's close handler resumes the game on a later browser task.
    await page.evaluate(() => new Promise(resolve => {
      document.querySelector('dialog').addEventListener('close', () => resolve(), { once: true })
      document.getElementById('resume').click()
    }))
  }
  const capture = async (name) => {
    if (!process.env.CAPTURE) return
    // Resizing the drawing buffer clears it. Redraw without moving the test clock.
    await step(0)
    await page.screenshot({ path: '.check/' + name + '.png' })
  }
  const checkFailure = async cause => {
    assert.equal(await page.textContent('#instruction'), cause)
    assert.equal(await page.textContent('#trigger'), 'Failed')
    assert.ok(await page.isHidden('#energy-miss'))
    assert.ok(await page.isDisabled('#trigger'))
    assert.ok(await page.isHidden('#hint'))
    const box = await page.locator('#trigger').boundingBox()
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await page.keyboard.press('Enter')
    await step(0, 'failure')
  }
  assert.deepEqual(errors, [])
  const tiles = page.locator('#progress button')
  const unlocked = page.locator('#progress button:enabled')
  await step(0, 'idle')
  assert.equal(await tiles.count(), 10)
  assert.equal(await unlocked.count(), 0)
  await tiles.first().evaluate(el => el.click())
  await step(0, 'idle')
  await tap()
  await step(0, 'load')
  assert.ok(await page.isDisabled('#trigger'))
  assert.ok(await page.isHidden('#hint'))
  await key()
  await step(0, 'load')
  await step(800, 'energy')
  for (const [width, height] of [[959, 800], [960, 800], [961, 800], [960, 820], [1024, 900], [1280, 720]]) {
    await page.setViewportSize({ width, height })
    await checkDeck(page, 'Lock energy')
  }
  await key()
  await step(1, 'field')
  assert.ok(await page.isVisible('#energy-miss'))
  await checkDeck(page, 'Lock confinement')
  await step(stages[0].sweep * 2, 'field')
  assert.ok(await page.isVisible('#energy-miss'))
  await page.keyboard.press('Enter')
  await step(360, 'failure')
  await checkFailure('Coulomb repulsion')
  await capture('failure')
  await step(740, 'over')
  assert.equal(await page.textContent('#cause'), 'Coulomb repulsion')
  assert.ok(await page.isEnabled('#trigger'))
  assert.ok(await page.isVisible('#hint'))
  assert.equal(await page.textContent('#trigger'), 'Retry')
  assert.equal(await page.textContent('#retry-stage'), 'Retry from Hydrogen')
  await capture('over')
  await key()
  await step(800, 'energy')
  await step(stages[0].sweep, 'energy')
  await key()
  await key()
  await step(1099, 'failure')
  await checkFailure('Target shattered')
  await step(1, 'over')
  assert.equal(await page.textContent('#cause'), 'Target shattered')
  await tap()
  await step(800, 'energy')
  const center = (s, i) => (s.sweep * Math.acos(1 - s.targets[i] / 90)) / Math.PI
  await step(center(stages[0], 0) - 50, 'energy')
  await key()
  assert.ok(await page.locator('#energy.good').isVisible())
  await checkDeck(page, 'Lock confinement')
  await step(stages[0].sweep + 100, 'field')
  await checkDeck(page, 'Lock confinement')
  await click('reset')
  await step(800, 'energy')
  await click('help')
  await step(9000, 'energy')
  await resume()
  await step(center(stages[0], 0), 'energy')
  await key()
  await checkDeck(page, 'Lock confinement', true)
  await page.setViewportSize({ width: 960, height: 800 })
  await step(stages[0].sweep + 100, 'field')
  await checkDeck(page, 'Lock confinement', true)
  await capture('confinement')
  await step(stages[0].sweep - 100, 'field')
  await key()
  await step(200, 'rescue')
  await checkDeck(page, 'One rescue sweep')
  await checkArc(page, stages[0], 1, stages[0].sweep * 1.15)
  await capture('rescue')
  await step(2000, 'failure')
  await checkFailure('Magnet quench')
  await click('reset')
  await click('sound')
  await click('quality')
  for (const [i, s] of stages.entries()) {
    if (i === 2) await page.setViewportSize({ width: 390, height: 844 })
    if (i === 5) await page.setViewportSize({ width: 1280, height: 720 })
    await step(800, 'energy')
    const description = await page.locator('#reaction-text').evaluate(el => ({
      text: el.innerText,
      lines: Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight)),
      fits: el.scrollWidth <= el.clientWidth,
    }))
    assert.equal(description.text, s.reaction)
    assert.match(description.text, /^[^.!?→]+$/)
    assert.ok(description.fits && description.lines >= 1 && description.lines <= 2, s.name + ' description')
    await click('help')
    assert.ok(await page.isChecked('#show-text'))
    assert.doesNotMatch(await page.innerText('dialog'), /→/)
    const preview = await page.innerText('#fact')
    assert.ok(preview.includes(s.fact))
    const toggle = await page.locator('#reaction-format').boundingBox()
    await click('show-formula')
    const formula = await page.innerText('#fact')
    assert.ok(formula.includes(s.equation) && !formula.includes(s.fact))
    assert.deepEqual(await page.locator('#reaction-format').boundingBox(), toggle)
    await resume()
    await step(0, 'energy')
    assert.equal(await page.innerText('#reaction-text'), s.equation)
    assert.ok(await page.locator('#reaction-text').evaluate(el => el.scrollWidth <= el.clientWidth))
    await click('help')
    assert.equal(await page.innerText('#fact'), formula)
    await click('show-text')
    assert.equal(await page.innerText('#fact'), preview)
    await resume()
    assert.equal(await page.innerText('#reaction-text'), s.reaction)
    if (i === 6) {
      await key()
      await key()
      await step(1100, 'over')
      assert.equal(await page.textContent('#retry-stage'), 'Retry from Silicon')
      assert.equal(await page.textContent('#best'), 'Fe')
      await capture('gold-retry')
      await page.setViewportSize({ width: 320, height: 568 })
      await capture('gold-retry-phone')
      // Only the first six elements are unlocked. Leave a reaction in progress
      // and recover the same Silicon retry without changing any run totals.
      assert.equal(await unlocked.count(), 6)
      const pending = await page.innerText('#result')
      await tiles.nth(6).evaluate(el => el.click())
      await step(0, 'over')
      await tiles.nth(5).tap()
      await step(800, 'energy')
      await click('watch')
      await step(200, 'fusion')
      await page.locator('#exit').tap()
      await step(0, 'over')
      assert.equal(await page.innerText('#result'), pending)
      await tap()
      assert.equal(await unlocked.count(), 0)
      for (const index of [4, 5]) {
        const stage = stages[index]
        await step(800, 'energy')
        assert.match(await page.textContent('#stage'), new RegExp(stage.name))
        await step(center(stage, 0), 'energy')
        await tap()
        await step(center(stage, 1), 'field')
        await tap()
        await step(fusionDuration(index), 'load')
      }
      await page.setViewportSize({ width: 1280, height: 720 })
      await step(800, 'energy')
      assert.match(await page.textContent('#stage'), /Gold/)
    }
    if (i === 9) await checkArc(page, s, 0)
    else await step(center(s, 0), 'energy')
    const lock = i >= 2 && i < 5 ? tap : key
    await lock()
    await checkDeck(page, 'Lock confinement', i !== 9)
    if (i === 9) await checkArc(page, s, 1)
    await step(center(s, 1), 'field')
    if (i === 2 || i === 9) await capture('field' + i)
    await lock()
    // At Og we deliberately missed Energy to exercise the slower rescue arc.
    if (i === 9) {
      assert.ok(await page.isHidden('#energy-miss'))
      await checkArc(page, s, 0, s.sweep * 1.15)
      await step(center(s, 0) * 1.15, 'rescue')
      await lock()
    }
    const impact = i === 2 ? 1420 : i === 9 ? 1720 : 840
    await step(impact - 1, 'fusion')
    await checkDeck(page, 'Synthesizing ' + s.name, i !== 9)
    if (i !== 9) assert.equal(await page.innerText('#resonance'), 'DOUBLE RESONANCE')
    await step(1, 'fusion')
    await checkDeck(page, s.name + ' synthesized', i !== 9)
    await step(700, 'fusion')
    if (i === 2 || i === 4 || i === 9) await capture('fusion' + i)
    if (i !== 9) {
      await step(fusionDuration(i) - impact - 700, 'load')
      continue
    }

    // Only the three decay clicks should start oscillators during the finale.
    await click('sound')
    await page.evaluate(() => {
      const start = OscillatorNode.prototype.start
      window.clicks = 0
      OscillatorNode.prototype.start = function (...args) {
        window.clicks++
        return start.apply(this, args)
      }
    })
    for (const [j, daughter] of ['²⁹⁰Lv', '²⁸⁶Fl', '²⁸²Cn'].entries()) {
      await step(j === 0 ? 1939 : 729, 'fusion')
      assert.equal(await page.evaluate(() => window.clicks), j)
      await step(1, 'fusion')
      const subtitle = 'α DECAY ' + (j + 1) + '/3 · ' + daughter
      assert.equal(await page.innerText('#era'), subtitle)
      if (j === 0) {
        await click('help')
        await step(5000, 'fusion')
        await resume()
      }
      await step(0, 'fusion')
      assert.equal(await page.innerText('#era'), subtitle)
      assert.equal(await page.evaluate(() => window.clicks), j + 1)
    }
    await step(780, 'won')
    assert.equal(await page.evaluate(() => window.clicks), 3)
    assert.equal(await page.textContent('#era'), s.era)
    await click('sound')
  }
  await capture('won')
  const summary = await page.locator('#summary strong').allInnerTexts()
  assert.deepEqual(summary.slice(0, 2), ['Og', 'Og'])
  assert.match(summary[2], /^\d+\.\d{2} s$/)
  assert.equal(summary[3], '20 / 20')
  assert.equal(await unlocked.count(), 10)
  await click('help')
  const records = await page.locator('#stats strong').allInnerTexts()
  assert.equal(records[0], 'Og')
  assert.equal(records[1], summary[2])
  assert.equal(await page.innerText('#stats .symbol'), 'Og')
  await click('show-formula')
  await resume()
  assert.equal(await page.textContent('#retry-stage'), '')
  const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('collider118')))
  assert.equal(stats.bestElement, 10)
  assert.equal(stats.perfectCount, 25)
  assert.ok(stats.bestTimeMs > 0)
  assert.equal(stats.sound, false)
  assert.equal(stats.high, false)

  await tiles.nth(8).tap()
  await step(800, 'energy')
  assert.match(await page.textContent('#stage'), /Practice.*Californium/)
  assert.equal(await page.innerText('#reaction-text'), stages[8].equation)
  for (const i of [0, 1]) {
    await step(center(stages[8], i))
    await key()
  }
  await step(300, 'fusion')
  assert.equal(await page.innerText('#resonance'), 'DOUBLE RESONANCE')
  await step(1200, 'fusion')
  const deckOpacity = () => page.locator('#deck').evaluate(async el => {
    await Promise.all(el.getAnimations().map(a => a.finished))
    return getComputedStyle(el).opacity
  })
  assert.equal(await deckOpacity(), '0')
  for (const [width, height] of [[320, 568], [568, 320], [768, 1024], [1280, 720]]) {
    await page.setViewportSize({ width, height })
    await checkDeck(page, 'Californium synthesized', true)
    await capture('cinema-' + width)
  }
  await step(1800, 'won')
  await key()
  await step(800, 'energy')
  assert.equal(await deckOpacity(), '1')
  assert.match(await page.textContent('#stage'), /Californium/)
  await page.keyboard.press('Escape')
  await step(0, 'won')
  assert.deepEqual(await page.locator('#summary strong').allInnerTexts(), summary)
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('collider118'))), stats)
  await page.reload()
  await step(0, 'idle')
  assert.equal(await page.locator('#best').textContent(), 'Og')
  assert.equal(await unlocked.count(), 10)
  await tiles.nth(1).tap()
  await click('watch')
  await step(840, 'fusion')
  assert.equal(await page.innerText('#reaction-text'), stages[1].equation)
  await page.keyboard.press('Escape')
  await step(0, 'idle')
  await tiles.nth(9).tap()
  await click('watch')
  await step(4360, 'fusion')
  assert.equal(await page.innerText('#reaction-text'), stages[9].equation)
  assert.equal(await page.innerText('#era'), 'α DECAY 1/3 · ²⁹⁰Lv')
  await click('exit')
  await step(0, 'idle')
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('collider118'))), stats)
  // This tab loaded before the winning run. Neither preferences nor a shorter
  // run may overwrite the other tab's records.
  await older.bringToFront()
  for (const id of ['sound', 'quality']) {
    await older.locator('#' + id).click()
    await older.locator('#' + id).click()
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('collider118'))), stats)
  }
  await page.reload()
  for (const id of ['sound', 'quality'])
    assert.equal(await page.getAttribute('#' + id, 'aria-pressed'), 'true')
  await older.keyboard.press('Space')
  await older.evaluate(dt => window.step(dt), 800 + center(stages[0], 0))
  await older.keyboard.press('Space')
  await older.evaluate(dt => window.step(dt), center(stages[0], 1))
  await older.keyboard.press('Space')
  assert.equal(await older.getAttribute('body', 'data-phase'), 'fusion')
  await older.close()
  await page.bringToFront()
  await page.reload()
  assert.equal(await page.textContent('#best'), 'Og')
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('collider118'))),
    { ...stats, sound: true, high: true, perfectCount: stats.perfectCount + 2 })
  console.log('Chrome passed Gold → Silicon → Iron, final gauge arcs and two-tab record protection.')
  assert.deepEqual(errors, [])
  console.log(
    'Chrome passed offline launch, touch, keyboard, pause, failure, rescue, all ten fusions and saved records.',
  )
  await context.close()
  await checkPhone()
} finally {
  await browser.close()
}
