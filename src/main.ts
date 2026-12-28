import * as T from 'three'
import './styles.css'
import { Engine } from './engine'
import { Chamber } from './chamber'
import { Particles } from './particles'
import { Hud, byId } from './hud'
import { readStats, savePreference, saveRecords } from './stats'
import { AudioRig } from './audio'

const e = new Engine(),
  hud = new Hud(),
  stats = readStats(),
  audio = new AudioRig()
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(45, 1, 0.1, 60)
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
renderer.setClearColor(0x020712)
renderer.toneMapping = T.ACESFilmicToneMapping
const chamber = new Chamber(scene),
  particles = new Particles(scene)
let distance = 12,
  clock = 0,
  stamp = performance.now(),
  paused = false,
  interacted = false
function resize() {
  const w = innerWidth,
    h = innerHeight,
    a = w / h
  camera.aspect = a
  distance = Math.max(12, 6.8 / a)
  camera.setViewOffset(w, h, 0, h * (a <= 0.75 ? 0.055 : 0.026), w, h)
  renderer.setPixelRatio(
    stats.high
      ? Math.min(devicePixelRatio, 1.8, Math.sqrt(3000000 / (w * h)))
      : Math.min(1, Math.sqrt(850000 / (w * h))),
  )
  renderer.setSize(w, h, false)
  chamber.extra.visible = particles.high = stats.high
}
function transition() {
  if (stats.sound) audio.transition(e)
  if (e.phase === 'fusion') {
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
  clock += dt / 1000
  const p = e.phase
  e.advance(dt)
  if (p !== e.phase) transition()
}
function draw() {
  chamber.update(e, clock)
  particles.update(e, clock)
  camera.position.z =
    distance -
    (e.phase === 'field' || e.phase === 'rescue' || e.phase === 'fusion' ? 0.26 * Math.exp(-e.age / 100) : 0)
  renderer.render(scene, camera)
  hud.draw(e, stats)
  if (stats.sound) audio.update(e)
}
function frame(now: number) {
  if (!paused) {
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
    i = e.active,
    old = e.resonances
  if (restart) e.restart()
  else e.press()
  if (!restart && i !== null) {
    const perfect = e.resonances > old
    if (perfect) saveRecords(stats, true)
    if (stats.sound) audio.lock(perfect)
  }
  if (restart || p !== e.phase) transition()
  hud.draw(e, stats)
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
byId('reset').onclick = () => {
  byId('reset').blur()
  press(true)
}
byId('quality').onclick = () => {
  stats.high = !stats.high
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
  } else audio.pause()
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
