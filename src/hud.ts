import { stages } from './elements'
import { hitWindow, pulse, type Engine, type Index } from './engine'
import { decayProducts, impactTime } from './event'
import type { Stats } from './stats'
export const byId = (id: string) => document.getElementById(id)!
const rad = Math.PI / 180
function point(a: number, r: number) {
  return [120 - Math.cos(rad * a) * r, 115 - Math.sin(rad * a) * r].join(' ')
}
function arc(a: number, b: number, r: number) {
  return 'M' + point(a, r) + ' A' + r + ' ' + r + ' 0 0 1 ' + point(b, r)
}
const markup = (i: Index) => `<svg viewBox="0 0 240 158">
 <path class="rim" d="${arc(0, 180, 111)}" stroke="currentColor" stroke-opacity=".42" stroke-width=".75"/>
 <path d="${arc(0, 180, 94)}" stroke="#71808b" stroke-width="2"/>
 <path class="fill" stroke="currentColor" stroke-width="2"/>
 ${Array.from({ length: 61 }, (_, j) =>
  `<path d="M${point(j * 3, 108)} L${point(j * 3, j % 5 ? 105 : 99)}" stroke="currentColor" stroke-opacity="${j % 5 ? 0.62 : 1}" stroke-width="${j % 5 ? 0.85 : 1.4}"/>`
 ).join('')}
 <path class="zone" stroke="var(--green)" stroke-width="7"/>
 <path class="tick" stroke="#ffda74" stroke-width="2"/>
 <g class="needle">
  <path d="M4 115L15 111L15 119Z" fill="white"/><path d="M12 115L35 115" stroke="white" stroke-width="2"/>
 </g>
 <text x="120" y="70" class="number"></text>
 <text x="120" y="93" class="unit"></text>
 <text x="120" y="135" class="label">${i ? 'CONFINEMENT' : 'ENERGY'}</text>
</svg>`
const time = (ms: number) => (ms / 1000).toFixed(2) + ' s'
const element = (n: number) => stages[n - 1]?.symbol ?? '—'
const faults = { quench: 'Magnet quench', repulsion: 'Coulomb repulsion', shatter: 'Target shattered' }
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
    this.el.querySelector('.unit')!.textContent = e.data.scale[this.index ? 3 : 1]
    const c = e.data.targets[this.index]
    const lock = e.locks[this.index]
    const sweep = lock?.sweep ?? e.sweep
    const { start, end } = hitWindow(sweep, c, e.data.width)
    this.el.querySelector('.zone')!.setAttribute('d', arc(pulse(start, sweep), pulse(end, sweep), 94))
    this.el.querySelector('.tick')!.setAttribute('d', 'M' + point(c, 85) + ' L' + point(c, 103))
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
      [a, , b] = e.data.scale
    const tremor = e.stage >= 7 && e.active === i ? 0.56 * Math.sin(e.age * 0.082) : 0
    this.needle.setAttribute('transform', 'translate(0 ' + tremor + ') rotate(' + angle + ' 120 115)')
    this.fill.setAttribute('d', arc(0, Math.max(0.001, angle), 94))
    const n = ((angle / 180) * (i ? b : a)).toFixed(1)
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
      row('Fastest <span class="symbol">Og</span>', s.bestTimeMs ? time(s.bestTimeMs) : '—') +
      row('Resonances', s.perfectCount)
    byId('fact').textContent = e.data.name + ' · ' + e.data.fact + ' Gauge values are illustrative.'
    this.dialog.showModal()
  }
  draw(e: Engine, s: Stats, decayStep: number) {
    const daughter = e.phase === 'fusion' && decayProducts[decayStep - 1]
    const approaching = e.phase === 'fusion' && e.sceneAge < impactTime(e.stage)
    const key = e.phase + e.stage + approaching + decayStep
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
      const era = byId('era')
      era.classList.toggle('decay', !!daughter)
      era.textContent = daughter
        ? `α DECAY ${decayStep}/${decayProducts.length} · ${daughter.label}`
        : e.data.era
      Array.from(byId('progress').children).forEach((el, i) => {
        el.className = i < e.reached ? 'complete' : i === e.stage ? 'current' : ''
      })
      const [label, instruction] = {
        idle: ['Start', ''],
        load: ['Loading', ''],
        energy: ['Lock', 'Lock energy'],
        field: ['Lock', 'Lock confinement'],
        rescue: ['Stabilize!', 'One rescue sweep'],
        failure: ['Failed', faults[e.fault]],
        fusion: approaching ? ['Fusing', 'Synthesizing ' + e.data.name] : ['Fused', e.data.name + ' synthesized'],
        over: ['Retry', ''],
        won: ['Replay', ''],
      }[p]
      const trigger = byId('trigger')
      const retryLabel = p === 'over' ? 'Retry from ' + stages[e.retryStage].name : ''
      trigger.toggleAttribute('disabled', p === 'failure' || p === 'load' || p === 'fusion')
      trigger.textContent = label
      trigger.setAttribute('aria-label', p === 'energy' || p === 'field' ? instruction : retryLabel || label)
      trigger.className = label.length > 6 ? 'small' : ''
      byId('hint').hidden = trigger.hasAttribute('disabled')
      byId('resonance').hidden = p !== 'field' || !e.locks[0]?.perfect
      byId('energy-miss').hidden = p !== 'field' || e.locks[0]?.hit !== false
      byId('instruction').textContent = instruction
      byId('notice').hidden = !instruction
      if (done) {
        byId('cause').textContent = p === 'won' ? 'Element 118 synthesized' : faults[e.fault]
        byId('outcome').textContent = p === 'won' ? 'Run complete' : 'Containment lost'
        byId('retry-stage').textContent = retryLabel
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
