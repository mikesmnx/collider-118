import * as T from 'three'
import './styles.css'
import { Engine } from './engine'
import { Chamber } from './chamber'
import { Particles } from './particles'
import { EventLight, smooth } from './event'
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
  camera = new T.PerspectiveCamera(42, 1, 0.1, 60)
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
let distance = 12,
  lockedAt = -Infinity,
  releasePush = 0,
  parallax = 1,
  clock = 0,
  stamp = performance.now(),
  paused = false,
  interacted = false
function resize() {
  const w = innerWidth,
    h = innerHeight,
    a = w / h
  camera.aspect = a
  distance = Math.max(11.6, 8.6 / a)
  camera.setViewOffset(w, h, 0, h * (a <= 0.75 ? 0.062 : 0.026), w, h)
  const ratio = stats.high
    ? Math.min(devicePixelRatio, 1.8, Math.sqrt(3000000 / (w * h)))
    : Math.min(1, Math.sqrt(850000 / (w * h)))
  renderer.setPixelRatio(ratio * renderScale)
  renderer.setSize(w, h, false)
  effects.resize(renderer.domElement.height, stats.high)
  chamber.extra.visible = particles.high = stats.high
}
function cameraPush() {
  if (e.phase === 'failure' || e.phase === 'load') return releasePush * (1 - smooth(e.age / 400))
  if (e.final || e.phase === 'idle' || e.phase === 'energy') return 0
  return smooth((clock - lockedAt) / 0.35) * (1 - smooth(event.post / 880))
}
function transition() {
  if (e.phase === 'field') lockedAt = clock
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
  parallax *= e.phase === 'idle' ? 1 : Math.exp(-dt / 170)
  const p = e.phase
  clock += e.advance(dt) / 1000
  if (p !== e.phase) transition()
}
function draw() {
  const lastDecay = event.decayStep
  event.update(e, clock)
  if (stats.sound && event.decayStep > lastDecay) audio.decayClick()
  chamber.update(event)
  particles.update(e, clock, event)
  effects.update(e, clock, event, particles.flares)
  const sway = reducedMotion.matches ? 0 : parallax
  const yaw = 0.54 + sway * 0.045 * Math.sin(clock * 0.39)
  const elevation = 0.32 + sway * 0.027 * Math.sin(clock * 0.48)
  const push = cameraPush()
  if (e.phase !== 'failure' && e.phase !== 'load') releasePush = push
  const recoil = event.post < 0 ? 0 : Math.sin(event.post / 58) * Math.exp(-event.post / 127)
  const d = distance * (reducedMotion.matches ? 1 : 1 - 0.085 * push + 0.044 * recoil)
  camera.position.setFromSphericalCoords(d, Math.PI / 2 - elevation, yaw)
  camera.lookAt(0, 0, 0)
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
  lockedAt = -Infinity
  releasePush = 0
  parallax = e.phase === 'idle' ? 1 : 0
  if (e.practice) {
    interacted = true
    audio.wake(stats.sound)
    transition()
  }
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
  lockedAt = clock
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
