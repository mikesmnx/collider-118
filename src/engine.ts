import { stages } from './elements.ts'
export type Phase = 'idle' | 'load' | 'energy' | 'field' | 'rescue' | 'fusion' | 'failure' | 'over' | 'won'
export type Fault = 'repulsion' | 'shatter' | 'quench'
export type Reading = { angle: number; sweep: number; hit: boolean; perfect: boolean }
export type Index = 0 | 1
export const GRACE = 18
export const FUSION_RATE = 0.5
export const fusionDuration = (stage: number) => (stage === 9 ? 3300 : stage === 2 ? 1950 : 1650) / FUSION_RATE
export const pulse = (t: number, sweep: number) => 90 * (1 - Math.cos((t * Math.PI) / sweep))
// Use the same time boundaries for scoring and the visible green arc.
export function hitWindow(sweep: number, center: number, width: number) {
  const timeAt = (a: number) => (sweep * Math.acos(1 - a / 90)) / Math.PI
  return { start: timeAt(center - width / 2) - GRACE, end: timeAt(center + width / 2) + GRACE }
}
export function measure(ms: number, sweep: number, center: number, width: number): Reading {
  const angle = pulse(ms, sweep)
  // Fold a full cycle back to the forward sweep.
  const forward = sweep - Math.abs((ms % (2 * sweep)) - sweep)
  const { start, end } = hitWindow(sweep, center, width)
  const hit = forward >= start && forward <= end
  return { angle, sweep, hit, perfect: Math.abs(angle - center) <= Math.min(3, width / 4) }
}

export class Engine {
  phase: Phase = 'idle'
  stage = 0
  reached = 0
  elapsed = 0
  age = 0
  private goldLocks = new Set<number>()
  private practiceStage: number | null = null
  get resonances() {
    return this.goldLocks.size
  }
  get doubleResonance() {
    return this.phase === 'fusion' && this.locks.every(lock => lock?.perfect && lock.sweep === this.data.sweep)
  }
  get practice() {
    return this.practiceStage !== null
  }
  get canChoose() {
    return this.practice || this.phase === 'idle' || this.final
  }
  // Each selection gets its own engine. The campaign stays exactly where it was.
  practiceElement(stage: number, unlocked: number) {
    if (!this.canChoose || !stages[stage] || stage >= unlocked) return null
    const session = new Engine()
    session.practiceStage = stage
    session.restart()
    return session
  }
  watch() {
    if (!this.practice || this.phase === 'fusion' || this.phase === 'failure') return
    this.locks = [null, null]
    this.enter('fusion')
  }
  retry: Index = 0
  fault: Fault = 'quench'
  locks: [Reading | null, Reading | null] = [null, null]
  get data() {
    return stages[this.stage]
  }
  get retryStage() {
    return Math.max(0, this.stage - 2)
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
  get playbackRate() {
    return this.phase === 'fusion' ? FUSION_RATE : 1
  }
  get sceneAge() {
    return this.age * this.playbackRate
  }
  get duration() {
    switch (this.phase) {
      case 'load':
        return 800
      case 'fusion':
        return fusionDuration(this.stage)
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
    this.stage = this.practiceStage ?? 0
    this.reached = this.elapsed = 0
    this.goldLocks.clear()
    this.load()
  }
  private fail(i: Index) {
    this.fault = i === 1 ? 'quench' : this.locks[0]!.angle < this.data.targets[0] ? 'repulsion' : 'shatter'
    this.enter('failure')
  }
  private ignite() {
    if (!this.practice) this.reached = this.stage + 1
    this.enter('fusion')
  }
  press() {
    if (this.practice && this.final) {
      this.restart()
      return
    }
    if (this.phase === 'over') {
      // Roll back current progress once, keeping the run clock and resonances.
      this.stage = this.reached = this.retryStage
      this.load()
      return
    }
    if (this.phase === 'idle' || this.phase === 'won') {
      this.restart()
      return
    }
    const i = this.active
    if (i === null) return
    const reading = measure(this.age, this.sweep, this.data.targets[i], this.data.width)
    this.locks[i] = reading
    if (reading.perfect && !this.practice) this.goldLocks.add(2 * this.stage + i)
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
  // Scale only the fusion portion of a frame, including frames crossing into
  // loading. The run clock counts the original duration for comparable records.
  advance(dt: number) {
    let sceneDelta = 0
    while (dt > 0) {
      const segment = Math.min(dt, this.duration - this.age)
      const played = segment * this.playbackRate
      sceneDelta += played
      this.age += segment
      const timed = this.active !== null || this.phase === 'load' || (this.phase === 'fusion' && this.reached < stages.length)
      if (!this.practice && timed) this.elapsed += played
      dt -= segment
      if (this.age < this.duration) break
      switch (this.phase) {
        case 'load':
          this.enter('energy')
          break
        case 'fusion':
          if (this.practice || this.reached === stages.length) this.enter('won')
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
    return sceneDelta
  }
  angle(i: Index) {
    return this.locks[i]?.angle ?? (this.active === i ? pulse(this.age, this.sweep) : 0)
  }
}
