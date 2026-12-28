import { stages } from './elements'
import type { Engine, Index } from './engine'
export const byId = (id: string) => document.getElementById(id)!
const rad = Math.PI / 180
function point(a: number, r: number) {
  return [120 - Math.cos(rad * a) * r, 115 - Math.sin(rad * a) * r].join(' ')
}
function arc(a: number, b: number, r: number) {
  return 'M' + point(a, r) + ' A' + r + ' ' + r + ' 0 0 1 ' + point(b, r)
}
const icons = [
  '<path fill="currentColor" d="M13 1L3 14h7l-1 9 12-14h-8l2-8z"/>',
  '<path d="M4 4v9a8 8 0 0 0 16 0V4h-5v9a3 3 0 0 1-6 0V4zM4 8h5m6 0h5"/>',
]
const markup = (i: Index) => `<svg viewBox="0 0 240 158">
 <path d="${arc(0, 180, 111)}" stroke="#304762" stroke-width="1"/>
 <path d="${arc(0, 180, 94)}" stroke="#192e44" stroke-width="10"/>
 <path d="${arc(0, 180, 94)}" stroke="var(--accent)" stroke-opacity=".48" stroke-width="2"/>
 <path class="fill" stroke="var(--accent)" stroke-width="8"/>
 ${Array.from({ length: 61 }, (_, j) => `<path d="M${point(j * 3, 108)} L${point(j * 3, j % 5 ? 104 : 99)}" stroke="${j % 5 ? '#7594af' : '#e0f6ff'}" stroke-width="${j % 5 ? 1 : 1.75}"/>`).join('')}
 <path class="zone" stroke="#46ff9a" stroke-width="11"/>
 <path class="tick" stroke="#ffdb4a" stroke-width="3"/>
 <g class="needle">
  <path d="M8 115L26 110L26 120Z" fill="#fff"/><path d="M25 115L51 115" stroke="#fff" stroke-width="3"/>
 </g>
 <g transform="translate(109,49) scale(.93)" color="var(--accent)" stroke="currentColor" stroke-width="2">${icons[i]}</g>
 <text x="120" y="99" class="number"></text>
 <text x="120" y="137" class="label">${i ? 'CONFINEMENT' : 'ENERGY'}</text>
</svg>`
export const defaults = { bestElement: 0, bestTimeMs: 0, perfectCount: 0, sound: true, high: true }
export type Stats = typeof defaults
export function readStats(): Stats {
  const values = { ...defaults }
  try {
    const saved = JSON.parse(localStorage.getItem('collider118') || '{}')
    for (const key of ['bestElement', 'bestTimeMs', 'perfectCount'] as const) {
      if (Number.isSafeInteger(saved[key]) && saved[key] >= 0) values[key] = saved[key]
    }
    if (values.bestElement > 10) values.bestElement = 0
    if (typeof saved.sound === 'boolean') values.sound = saved.sound
    if (typeof saved.high === 'boolean') values.high = saved.high
  } catch {
    /* Storage may be disabled inside an iframe. */
  }
  return values
}
export function save(stats: Stats) {
  try {
    localStorage.setItem('collider118', JSON.stringify(stats))
  } catch {}
}
const time = (ms: number) => (ms / 1000).toFixed(2) + ' s'
const element = (n: number) => stages[n - 1]?.symbol ?? '—'
const row = (label: string, value: string | number) =>
  '<div>' + label + '<strong>' + value + '</strong></div>'
class Dial {
  el: HTMLElement
  needle: SVGGElement
  num: SVGTextElement
  fill: SVGPathElement
  constructor(public index: Index) {
    this.el = byId(index ? 'field' : 'energy')
    this.el.innerHTML = markup(index)
    this.needle = this.el.querySelector('.needle')!
    this.num = this.el.querySelector('.number')!
    this.fill = this.el.querySelector('.fill')!
  }
  target(e: Engine) {
    const c = e.data.targets[this.index],
      w = e.data.width / 2
    this.el.querySelector('.zone')!.setAttribute('d', arc(c - w, c + w, 94))
    this.el.querySelector('.tick')!.setAttribute('d', 'M' + point(c, 85) + ' L' + point(c, 103))
    const lock = e.locks[this.index]
    this.el.className =
      'dial ' +
      (lock
        ? lock.hit
          ? 'good'
          : 'miss'
        : e.active === this.index
          ? 'live'
          : e.phase === 'idle'
            ? ''
            : 'waiting')
  }
  draw(e: Engine) {
    const i = this.index,
      angle = e.angle(i),
      [a, u, b, v] = e.data.scale
    const tremor = e.stage >= 7 && e.active === i ? 0.56 * Math.sin(e.age * 0.082) : 0
    this.needle.setAttribute('transform', 'translate(0 ' + tremor + ') rotate(' + angle + ' 120 115)')
    this.fill.setAttribute('d', arc(0, Math.max(0.001, angle), 94))
    const n = ((angle / 180) * (i ? b : a)).toFixed(1) + ' ' + (i ? v : u)
    if (this.num.textContent !== n) this.num.textContent = n
  }
}
export class Hud {
  dials = [new Dial(0), new Dial(1)]
  dialog = document.querySelector('dialog')!
  last = ''
  constructor() {
    byId('progress').innerHTML = stages
      .map((d) => `<span title="${d.name}"><small>${d.product[0]}</small>${d.symbol}</span>`)
      .join('')
  }
  prefs(stats: Stats) {
    const { sound, high } = stats
    byId('sound').innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="' +
      (sound ? 'M16 8q4 4 0 8m3-11q7 7 0 14' : 'M16 9l6 6m0-6l-6 6') +
      '"/></svg>'
    byId('sound').title = sound ? 'Mute sound' : 'Enable sound'
    byId('quality').title = 'Graphics · ' + (high ? 'High' : 'Low')
    byId('quality').classList.toggle('low', !high)
    byId('quality').setAttribute('aria-pressed', String(high))
    byId('sound').setAttribute('aria-pressed', String(sound))
  }
  info(e: Engine, s: Stats) {
    byId('stats').innerHTML =
      row('Best element', element(s.bestElement)) +
      row('Fastest Og', s.bestTimeMs ? time(s.bestTimeMs) : '—') +
      row('Resonances', s.perfectCount)
    byId('fact').textContent = e.data.name + ' · ' + e.data.fact + ' Gauge values are illustrative.'
    this.dialog.showModal()
  }
  draw(e: Engine, s: Stats) {
    const key = e.phase + e.stage
    if (this.last !== key) {
      this.last = key
      const p = e.phase,
        done = e.final
      document.body.dataset.phase = p
      byId('intro').hidden = p !== 'idle'
      byId('reaction').hidden = p === 'idle' || done
      byId('result').hidden = !done
      byId('best').textContent = element(s.bestElement)
      byId('stage').textContent = (e.stage + 1).toString().padStart(2, '0') + ' / 10   ·   ' + e.data.name
      byId('formula').textContent = e.data.reaction
      byId('formula').classList.toggle('long', e.data.reaction.length > 23)
      byId('era').textContent = e.data.era
      Array.from(byId('progress').children).forEach((el, i) => {
        el.className = i < e.reached ? 'complete' : i === e.stage ? 'current' : ''
      })
      const label = {
        idle: 'Start',
        load: 'Loading',
        energy: 'Lock',
        field: 'Ignite',
        rescue: 'Stabilize!',
        failure: 'Quench',
        fusion: 'Fused',
        over: 'Retry',
        won: 'Replay',
      }[p]
      const trigger = byId('trigger')
      trigger.textContent = label
      trigger.setAttribute('aria-label', label)
      trigger.className = label.length > 6 ? 'small' : ''
      byId('notice').textContent =
        p === 'rescue'
          ? 'One rescue sweep'
          : p === 'fusion'
            ? e.data.name + ' synthesized'
            : p === 'field' && e.locks[0]?.perfect
              ? 'Resonance!'
              : p === 'energy'
                ? 'Lock energy'
                : p === 'field'
                  ? 'Lock field'
                  : ''
      if (done) {
        byId('cause').textContent =
          p === 'won'
            ? 'Element 118 synthesized'
            : { quench: 'Magnet quench', repulsion: 'Coulomb repulsion', shatter: 'Target shattered' }[
                e.fault
              ]
        byId('outcome').textContent = p === 'won' ? 'Run complete' : 'Containment lost'
        byId('summary').innerHTML =
          row('Reached', element(e.reached)) +
          row('Best', element(s.bestElement)) +
          row('Time', time(e.elapsed)) +
          row('Resonances', e.resonances)
      }
      this.dials.forEach((d) => d.target(e))
    }
    this.dials.forEach((d) => d.draw(e))
  }
}
