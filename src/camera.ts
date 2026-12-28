import { PerspectiveCamera } from 'three'
import type { Engine } from './engine'
import { decayStart, impactTime, smooth } from './event.ts'

// Offsets from the playing view. Angles are in radians, push is the
// fraction of the normal viewing distance travelled towards the collision.
type Shot = { yaw: number; elevation: number; push: number }
const shots: Record<string, Shot> = {
  // Open up the beamline to see the electron spiral and the three alphas.
  H:  { yaw: -0.54, elevation: -0.20, push: 0.44 },
  He: { yaw:  0.19, elevation: -0.34, push: 0.36 },
  C:  { yaw: -0.48, elevation: -0.29, push: 0.38 },
  O:  { yaw: -0.30, elevation:  0.26, push: 0.36 },
  Si: { yaw: -0.56, elevation:  0.12, push: 0.34 },
  Fe: { yaw:  0.23, elevation: -0.28, push: 0.40 },
  Au: { yaw: -0.45, elevation:  0.23, push: 0.35 },
  U:  { yaw: -0.26, elevation: -0.38, push: 0.34 },
  Cf: { yaw: -0.54, elevation: -0.12, push: 0.35 },
  Og: { yaw: -0.74, elevation: -0.30, push: 0.38 },
}
const rest = { yaw: 0, elevation: 0, push: 0, center: 0 }

export class ColliderCamera extends PerspectiveCamera {
  private pose = { ...rest }
  private from = { ...rest }
  private returnStart = -Infinity

  constructor() {
    super(42, 1, 0.1, 60)
  }

  // Exiting practice resumes an existing phase, so its age can't time the glide.
  transition(returnStart = -Infinity) {
    Object.assign(this.from, this.pose)
    this.returnStart = returnStart
  }

  update(e: Engine, time: number, reducedMotion: boolean) {
    const pose = this.pose
    Object.assign(pose, rest)
    if (!reducedMotion) {
      if (e.phase === 'idle' || e.final) {
        const progress = smooth((time - this.returnStart) / 0.55)
        this.release(progress)
        if (e.phase === 'idle') {
          pose.yaw += progress * 0.045 * Math.sin(time * 0.39)
          pose.elevation += progress * 0.027 * Math.sin(time * 0.48)
        }
      } else if (e.phase === 'load' || e.phase === 'failure') {
        this.release(smooth(e.age / 400))
      } else if (e.phase === 'field' || e.phase === 'rescue') {
        const progress = smooth(e.age / 350)
        this.release(progress)
        pose.push += 0.085 * progress
      } else if (e.phase === 'fusion') {
        this.fusion(e)
      }
    }
    const distance = Math.max(11.6, 8.6 / this.aspect) * (1 - pose.push)
    this.position.setFromSphericalCoords(distance, Math.PI / 2 - 0.32 - pose.elevation, 0.54 + pose.yaw)
    this.lookAt(0, 0, 0)
    // As the controls fade, reclaim their space, especially in portrait.
    const offset = (this.aspect <= 0.75 ? 0.062 : 0.026) * (1 - pose.center)
    if (this.view?.fullWidth !== this.aspect || this.view.offsetY !== offset)
      this.setViewOffset(this.aspect, 1, 0, offset, this.aspect, 1)
  }

  private release(progress: number) {
    this.pose.yaw = this.from.yaw * (1 - progress)
    this.pose.elevation = this.from.elevation * (1 - progress)
    this.pose.push = this.from.push * (1 - progress)
    this.pose.center = this.from.center * (1 - progress)
  }

  private fusion(e: Engine) {
    const symbol = e.data.symbol
    const shot = shots[symbol]
    const impact = impactTime(e.stage)
    const post = e.sceneAge - impact
    const tail = e.duration * e.playbackRate - impact
    const finale = symbol === 'Og'
    // Keep room for the lower alpha and for calcium's wide initial orbit.
    const delay = symbol === 'C' || finale ? 0.4 * impact : 0
    const approach = smooth((e.sceneAge - delay) / (impact - delay))
    // Arrive at the closest point on contact. Continue orbiting as the
    // tracks unfold, returning along a different arc as the view widens.
    const peak = finale ? 570 : 300
    const orbit = smooth(e.sceneAge / (impact + peak)) * (1 - smooth((post - peak) / (tail - peak)))
    const recoil = post > 0 ? 0.09 * (1 - Math.exp(-post / 45)) * Math.exp(-post / 450) : 0
    const pullback = smooth(post / tail)
    this.release(approach)
    this.pose.yaw += shot.yaw * orbit
    this.pose.elevation += shot.elevation * smooth(e.sceneAge / impact) * (1 - smooth(post / (finale ? decayStart : 700)))
    this.pose.push += (shot.push * approach - recoil) * (1 - pullback)
    this.pose.center += approach * (1 - pullback)
  }
}
