import * as T from 'three'
import './styles.css'
import { Engine } from './engine'
import { ColliderCamera } from './camera'
import { Chamber } from './chamber'
import { Particles } from './particles'
import { EventLight } from './event'
import { Effects } from './shaders/effects'
import { Hud, byId } from './hud'
import { readStats, savePreference, saveRecords } from './stats'
import { AudioRig } from './audio'

const campaign = new Engine(),
  hud = new Hud(),
  stats = readStats(),
  audio = new AudioRig()
let e = campaign
const scene = new T.Scene(),
  camera = new ColliderCamera()
const canvas = byId('reactor') as HTMLCanvasElement
const context = canvas.getContext('webgl2', {
  alpha: false,
  antialias: true,
  powerPreference: 'high-performance',
})
if (!context) {
  byId('deck').hidden = true
  byId('notice').textContent = 'Enable WebGL 2 and reload to play.'
  document.querySelector('header')!.hidden = true
  throw new Error('WebGL 2 unavailable')
}
const renderer = new T.WebGLRenderer({
  canvas,
  context,
  alpha: false,
  antialias: true,
  powerPreference: 'high-performance',
})
renderer.setClearColor(0x05080d)
renderer.toneMapping = T.ACESFilmicToneMapping
const chamber = new Chamber(scene),
  particles = new Particles(scene),
  effects = new Effects(scene),
  event = new EventLight()
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
let renderScale = 1,
  frameCount = 0,
  measuredMs = 0
let clock = 0,
  stamp = performance.now(),
  paused = false,
  interacted = false
function resize() {
  const w = innerWidth,
    h = innerHeight
  camera.aspect = w / h
  const ratio = stats.high
    ? Math.min(devicePixelRatio, 1.8, Math.sqrt(3000000 / (w * h)))
    : Math.min(1, Math.sqrt(850000 / (w * h)))
  renderer.setPixelRatio(ratio * renderScale)
  renderer.setSize(w, h, false)
  effects.resize(renderer.domElement.height, stats.high)
  chamber.extra.visible = particles.high = stats.high
}
function transition() {
  camera.transition()
  if (stats.sound) audio.transition(e)
  if (!e.practice && e.phase === 'fusion') {
    stats.bestElement = Math.max(stats.bestElement, e.reached)
    if (e.reached === 10 && (!stats.bestTimeMs || e.elapsed < stats.bestTimeMs))
      stats.bestTimeMs = Math.round(e.elapsed)
    saveRecords(stats)
  }
}
function tick(now: number) {
  const dt = Math.max(0, now - stamp)
  stamp = Math.max(now, stamp)
  if (paused) return
  const p = e.phase
  clock += e.advance(dt) / 1000
  if (p !== e.phase) transition()
}
function draw() {
  const lastDecay = event.decayStep
  event.update(e, clock)
  if (stats.sound && event.decayStep > lastDecay) audio.decayClick()
  camera.update(e, clock, reducedMotion.matches)
  chamber.update(event, e.doubleResonance)
  particles.update(e, clock, event)
  // Keep the flash in front of the nucleus as the viewing angle changes.
  particles.flash.position.copy(camera.position).setLength(1.25)
  effects.update(e, clock, event, particles.flares)
  renderer.render(scene, camera)
  hud.draw(e, stats, event.decayStep)
  if (stats.sound) audio.update(e)
}
// If sustained GPU load threatens the short late-stage windows, reduce
// only the 3D buffer, between sweeps. SVG gauges stay at full resolution.
function sampleFrame(dt: number) {
  if (renderScale <= 0.7 || dt <= 0 || dt > 120 || e.phase === 'fusion') return
  measuredMs += dt
  frameCount++
  if (frameCount < 40 || e.active !== null) return
  if (measuredMs / frameCount > 32) {
    renderScale = Math.max(0.7, renderScale * 0.82)
    resize()
  }
  measuredMs = frameCount = 0
}
function frame(now: number) {
  if (!paused) {
    sampleFrame(now - stamp)
    tick(now)
    draw()
  }
  requestAnimationFrame(frame)
}
function press(restart = false) {
  if (paused || (!restart && e.phase === 'failure')) return
  tick(performance.now())
  interacted = true
  audio.wake(stats.sound)
  const p = e.phase,
    i = e.active
  if (restart) {
    audio.clearEffects()
    e.restart()
  } else e.press()
  if (!restart && p !== e.phase && !reducedMotion.matches) {
    byId('trigger').animate(
      [{ transform: 'translateY(.12em) scale(.94)', boxShadow: 'none' }, {}],
      { duration: 165, easing: 'ease-out' },
    )
  }
  if (!restart && i !== null) {
    const perfect = !!e.locks[i]?.perfect
    if (perfect && !e.practice) saveRecords(stats, true)
    if (stats.sound) audio.lock(perfect, e.doubleResonance)
  }
  if (restart || p !== e.phase) transition()
  hud.draw(e, stats, event.decayStep)
}
function pause() {
  const next = document.hidden || hud.dialog.open
  if (paused === next) return
  paused = next
  stamp = performance.now()
  if (paused) audio.pause()
  else if (interacted) audio.wake(stats.sound)
}
let message = 0
function notify(s: string) {
  byId('toast').textContent = s
  clearTimeout(message)
  message = window.setTimeout(() => (byId('toast').textContent = ''), 1350)
}
byId('trigger').addEventListener('pointerdown', (ev) => {
  if (ev.isPrimary && ev.button === 0) {
    ev.preventDefault()
    press()
  }
})
byId('trigger').onclick = (ev) => {
  if (ev.detail === 0) press()
}
window.addEventListener('keydown', (ev) => {
  if (hud.dialog.open || ev.altKey || ev.ctrlKey || ev.metaKey) return
  if (ev.key === 'Escape') exitPractice()
  if (ev.code === 'Space' || ev.key === 'Enter') {
    if (
      ev.target instanceof HTMLButtonElement &&
      ev.target.id !== 'trigger' &&
      ev.target.matches(':focus-visible')
    )
      return
    ev.preventDefault()
    if (!ev.repeat) press()
  }
})
function selectSession(next: Engine) {
  audio.clearEffects()
  e = next
  stamp = performance.now()
  if (e.practice) {
    interacted = true
    audio.wake(stats.sound)
    transition()
  } else camera.transition(clock)
  draw()
}
byId('progress').onclick = ev => {
  const tile = (ev.target as HTMLElement).closest('button')
  if (paused || !tile || tile.disabled) return
  const next = e.practiceElement(Number(tile.value), stats.bestElement)
  if (next) {
    tile.blur()
    selectSession(next)
  }
}
function exitPractice() {
  if (!paused && e.practice) selectSession(campaign)
}
byId('exit').onclick = exitPractice
byId('watch').onclick = () => {
  byId('watch').blur()
  if (paused || !e.practice) return
  const p = e.phase
  e.watch()
  if (p === e.phase) return
  audio.clearEffects()
  transition()
  draw()
}
byId('reset').onclick = () => {
  byId('reset').blur()
  press(true)
}
byId('quality').onclick = () => {
  stats.high = !stats.high
  renderScale = 1
  measuredMs = frameCount = 0
  savePreference(stats, 'high')
  resize()
  hud.prefs(stats)
  byId('quality').blur()
  notify('Graphics · ' + (stats.high ? 'High' : 'Low'))
}
byId('sound').onclick = () => {
  stats.sound = !stats.sound
  if (stats.sound) {
    interacted = true
    audio.wake(true)
  } else {
    audio.clearEffects()
    audio.pause()
  }
  hud.prefs(stats)
  savePreference(stats, 'sound')
  byId('sound').blur()
  notify(stats.sound ? 'Sound on' : 'Muted')
}
byId('help').onclick = () => {
  hud.info(e, stats)
  pause()
}
byId('reaction-format').onchange = () => {
  stats.formulas = (byId('show-formula') as HTMLInputElement).checked
  savePreference(stats, 'formulas')
  hud.draw(e, stats, event.decayStep)
}
byId('close').onclick = byId('resume').onclick = () => hud.dialog.close()
hud.dialog.onclose = () => {
  byId('help').blur()
  pause()
}
document.addEventListener('visibilitychange', pause)
window.addEventListener('resize', resize)
hud.prefs(stats)
resize()
pause()
draw()
requestAnimationFrame(frame)
