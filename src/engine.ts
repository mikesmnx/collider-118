import { stages } from './elements.ts'
export type Phase = 'idle' | 'load' | 'energy' | 'field' | 'rescue' | 'fusion' | 'failure' | 'over' | 'won'
export type Fault = 'repulsion' | 'shatter' | 'quench'
export type Reading = { angle: number; hit: boolean; perfect: boolean }
export type Index = 0 | 1
export const GRACE = 18
export const pulse = (t: number, sweep: number) => 90 * (1 - Math.cos((t * Math.PI) / sweep))
export function measure(ms: number, sweep: number, center: number, width: number): Reading {
  const angle = pulse(ms, sweep)
  // Fold a full cycle back to the forward sweep, then pad both boundaries in time.
  const forward = sweep - Math.abs((ms % (2 * sweep)) - sweep)
  const timeAt = (a: number) => (sweep * Math.acos(1 - a / 90)) / Math.PI
  const hit = forward >= timeAt(center - width / 2) - GRACE && forward <= timeAt(center + width / 2) + GRACE
  return { angle, hit, perfect: Math.abs(angle - center) <= Math.min(3, width / 4) }
}

export class Engine {
  phase: Phase = 'idle'
  stage = 0
  reached = 0
  elapsed = 0
  age = 0
  resonances = 0
  retry: Index = 0
  fault: Fault = 'quench'
  locks: [Reading | null, Reading | null] = [null, null]
  get data() {
    return stages[this.stage]
  }
  get active(): Index | null {
    return this.phase === 'energy'
      ? 0
      : this.phase === 'field'
        ? 1
        : this.phase === 'rescue'
          ? this.retry
          : null
  }
  get sweep() {
    return this.data.sweep * (this.phase === 'rescue' ? 1.15 : 1)
  }
  get duration() {
    switch (this.phase) {
      case 'load':
        return 800
      case 'fusion':
        return this.stage === 9 ? 3300 : this.stage === 2 ? 1950 : 1650
      case 'rescue':
        return this.sweep
      case 'failure':
        return 1100
      default:
        return Infinity
    }
  }
  get final() {
    return this.phase === 'over' || this.phase === 'won'
  }
  private enter(p: Phase) {
    this.age = 0
    this.phase = p
  }
  private load() {
    this.locks = [null, null]
    this.enter('load')
  }
  restart() {
    this.stage = this.reached = this.elapsed = this.resonances = 0
    this.load()
  }
  private fail(i: Index) {
    this.fault = i === 1 ? 'quench' : this.locks[0]!.angle < this.data.targets[0] ? 'repulsion' : 'shatter'
    this.enter('failure')
  }
  private ignite() {
    this.reached = this.stage + 1
    this.enter('fusion')
  }
  press() {
    if (this.phase === 'idle' || this.final) {
      this.restart()
      return
    }
    const i = this.active
    if (i === null) return
    const reading = measure(this.age, this.sweep, this.data.targets[i], this.data.width)
    this.locks[i] = reading
    if (reading.perfect) this.resonances++
    if (this.phase === 'energy') {
      this.enter('field')
      return
    }
    if (this.phase === 'rescue') {
      if (reading.hit) this.ignite()
      else this.fail(i)
      return
    }
    const first = this.locks[0]!.hit
    if (first && reading.hit) this.ignite()
    else if (!first && !reading.hit) this.fail(0)
    else {
      this.retry = first ? 1 : 0
      this.locks[this.retry] = null
      this.enter('rescue')
    }
  }
  advance(dt: number) {
    while (dt > 0) {
      const segment = Math.min(dt, this.duration - this.age)
      this.age += segment
      if (this.active !== null || this.phase === 'load' || (this.phase === 'fusion' && this.reached < 10))
        this.elapsed += segment
      dt -= segment
      if (this.age < this.duration) return
      switch (this.phase) {
        case 'load':
          this.enter('energy')
          break
        case 'fusion':
          if (this.reached === 10) this.enter('won')
          else {
            this.stage++
            this.load()
          }
          break
        case 'rescue':
          this.press()
          break
        case 'failure':
          this.enter('over')
          break
      }
    }
  }
  angle(i: Index) {
    return this.locks[i]?.angle ?? (this.active === i ? pulse(this.age, this.sweep) : 0)
  }
}
