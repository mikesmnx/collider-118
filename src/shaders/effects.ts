import * as T from 'three'
import { glow } from './light'
import type { Engine } from '../engine'

const tau = 2 * Math.PI
// An axial cone of light expands into the detector. Angular wisps are evaluated
// on the 3D surface, so it remains translucent when seen through the viewport.
function cone() {
  const mat = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, power: { value: 0 }, tint: { value: new T.Color() } },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `varying vec2 coord;
    void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 coord;
    uniform vec3 tint;uniform float time,power;
    void main(){
      float a=coord.x*6.2831853;
      float w=sin(a*35.+2.*sin(a*17.+time)+coord.y*4.);
      float trail=.22+.26*w*w+.6*pow(max(0.,cos(15.*a+sin(time*2.))),8.);
      float fade=sin(coord.y*3.14159);
      gl_FragColor=vec4(tint,fade*trail*power);
      #include <colorspace_fragment>
    }`,
  })
  return new T.Mesh(new T.ConeGeometry(2.95, 3.8, 96, 1, true).rotateX(Math.PI / 2), mat)
}

export class Effects {
  private radiation = cone()
  private cross = Array.from({ length: 4 }, () => glow(0x56f6ff, 1.38, 0.063))
  private foil = new T.Mesh(new T.CylinderGeometry(0.9, 0.94, 0.13, 40), new T.MeshNormalMaterial())
  private silicon = new T.Mesh(
    new T.IcosahedronGeometry(1.09, 0),
    new T.MeshBasicMaterial({ wireframe: true, color: 0xbbfaff, transparent: true, opacity: 0.66 }),
  )
  private lines = Array.from({ length: 4 }, () => glow(0xff9a37, 2, 0.07))
  private halo = glow(0x64baff, 5, 5, true)
  constructor(root: T.Group) {
    this.radiation.position.z = -1.72
    root.add(this.radiation, this.foil, this.silicon, this.halo, ...this.cross, ...this.lines)
    this.halo.position.z = -1.6
  }
  update(e: Engine, t: number, made: boolean, post: number) {
    const s = e.stage,
      field = e.angle(1) / 180,
      focus = e.phase === 'field' || e.phase === 'rescue'
    const idle = e.phase === 'idle'
    const beam = this.radiation,
      uni = beam.material.uniforms
    beam.visible = !e.final
    uni.time.value = t
    uni.power.value = idle
      ? 0.13
      : made
        ? [3, 7, 8, 9].includes(s)
          ? 0.72
          : 0.32
        : 0.09 + (0.27 * e.angle(0)) / 180
    uni.tint.value.setHex(idle ? 0x0f7cff : s === 3 || s === 8 ? 0x18efff : e.data.tint)
    this.halo.visible = made || idle
    this.halo.material.uniforms.tint.value.copy(uni.tint.value)
    this.halo.material.uniforms.power.value = idle ? 0.18 : Math.max(0, 0.63 - post / 2200)
    this.halo.scale.setScalar(idle ? 1.18 + 0.04 * Math.sin(t * 1.5) : 1.24)
    this.cross.forEach((v, i) => {
      v.visible = focus
      const a = (i * tau) / 4 + Math.PI / 4
      v.position.set(Math.cos(a) * (2.56 - field * 1.46), Math.sin(a) * (2.56 - field * 1.46), 0.56)
      v.rotation.z = a
    })
    this.foil.visible = (s === 8 && made) || (s === 9 && !made && !e.final)
    this.foil.position.set(s === 9 ? -0.32 : 0, -0.8, -0.25)
    this.foil.rotation.x = 0.22
    this.silicon.visible = s === 4 && made
    this.silicon.rotation.set(t, t * 0.7, 0)
    this.lines.forEach((v, i) => {
      v.visible = idle || made
      const a = (i * tau) / 4 + 0.55 * Math.sin(t * 0.72 + i)
      v.rotation.z = a
      v.position.set(0.32 * Math.cos(a), 0.32 * Math.sin(a), 0.66)
      v.material.uniforms.power.value = 0.23 + 0.17 * Math.sin(t * 4 + i)
    })
  }
}
