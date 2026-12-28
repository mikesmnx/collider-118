import * as T from 'three'
import { deposits, seed, smooth, tau, type EventLight } from '../event.ts'
import type { Engine } from '../engine'
import { glow } from './light.ts'

// Paired ribbon vertices keep a fine, antialiased core even on phone screens.
// The opposite charges describe opposite helices about the axial magnetic field.
function trajectories() {
  const pos: number[] = [], tangent: number[] = [], info: number[] = [], triangles: number[] = []
  function track(point: (u: number) => T.Vector3, kind: number, arrival: number, steps: number) {
    for (let j = 0; j <= steps; j++) {
      const u = j / steps, p = point(u), d = point(u + 0.0001).sub(p).normalize()
      const k = pos.length / 3
      for (const edge of [-1, 1]) {
        pos.push(p.x, p.y, p.z)
        tangent.push(d.x, d.y, d.z)
        info.push(u, edge, kind, arrival)
      }
      if (j) triangles.push(k-2, k-1, k, k, k-1, k+1)
    }
  }
  for (let i = 0; i < 30; i++) {
    const sign = i % 2 ? 1 : -1
    const a = i * 2.4
    const radius = 0.25 + 1.33 * seed(i + 7)
    const turns = sign * tau * (0.32 + seed(i + 39) * 0.71) / radius
    const dx = (seed(i + 218) - 0.5) * 8.6
    track(u => new T.Vector3(
      u * dx,
      radius * (Math.cos(a + turns * u) - Math.cos(a)),
      radius * (Math.sin(a + turns * u) - Math.sin(a)),
    ), sign, 220 + seed(i) * 370, 96)
  }
  for (const { end, arrival, neutron } of deposits)
    track(u => end.clone().multiplyScalar(u), neutron ? 3 : 2, arrival, 16)

  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('direction', new T.Float32BufferAttribute(tangent, 3))
  g.setAttribute('info', new T.Float32BufferAttribute(info, 4))
  g.setIndex(triangles)
  return new T.Mesh(g, new T.ShaderMaterial({
    uniforms: { post: { value: 0 }, tint: { value: new T.Color() }, width: { value: 0.01 }, angle: { value: 0 } },
    side: T.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec3 direction;
      attribute vec4 info;
      uniform float width,angle;
      varying vec4 line;
      void main(){
        line=info;
        vec3 point=position, along=direction;
        if(abs(info.z)<1.5){
          mat2 turn=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
          point.yz=turn*point.yz;
          along.yz=turn*along.yz;
        }
        vec4 p=modelViewMatrix*vec4(point,1.);
        vec3 d=mat3(modelViewMatrix)*along;
        vec2 screen=d.xy*p.z-p.xy*d.z;
        p.xy+=normalize(vec2(-screen.y,screen.x))*info.y*width*(-p.z);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float post;
      varying vec4 line;
      void main(){
        float age=post-line.x*line.w;
        if(age<0.) discard;
        bool neutral=line.z>1.5;
        float core=exp(-100.*line.y*line.y);
        float halo=exp(-6.*line.y*line.y);
        float head=exp(-age/30.);
        vec3 c=neutral ? (line.z>2.5?vec3(.18,.84,1.):vec3(1.,.36,.018)):
          mix(line.z<0.?vec3(.018,.36,1.):vec3(.4,.96,1.),tint,.14);
        float energy=(core+.15*halo)*exp(-age/460.)*(neutral?1.55:.93);
        if(line.z>2.5)energy*=smoothstep(.2,.25,fract(line.x*16.));
        gl_FragColor=vec4(mix(c,vec3(1.),.32*head),min(1.,energy+.5*halo*head));
        #include <colorspace_fragment>
      }`,
  }))
}

function beamline(converging = false) {
  const shape = converging ? new T.PlaneGeometry(1, 0.9).translate(0.5, 0, 0) : new T.PlaneGeometry(4.79, 1.34)
  return new T.Mesh(shape, new T.ShaderMaterial({
    defines: converging ? { CONVERGING: 1 } : {},
    uniforms: { time: { value: 0 }, power: { value: 0 }, tint: { value: new T.Color() } },
    transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: `
      varying vec2 coord;
      void main(){
        coord=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 coord;
      uniform float time,power;
      uniform vec3 tint;
      void main(){
        #ifdef CONVERGING
        float x=.5+.5*coord.x, y=abs(coord.y);
        float pulse=.5+.5*cos(17.*x+time*8.);
        float a=(1.2*exp(-y*70.)+.4*exp(-y*11.)+.08*exp(-y*4.))*(.62+.6*pulse);
        a+=.36*exp(-y*3.-x*9.);
        #else
        float x=abs(coord.x), y=abs(coord.y);
        float pulse=.5+.5*cos(31.*x+time*11.);
        float thread=abs(y-.035-.012*sin(x*17.+time*3.));
        float a=1.2*exp(-y*98.)+.42*exp(-y*18.)+.105*exp(-y*5.);
        a+=.2*exp(-thread*200.)*pulse+.38*exp(-y*3.-(1.-x)*15.);
        #endif
        gl_FragColor=vec4(mix(tint,vec3(1.),.91*exp(-y*85.)),min(1.,a*power));
        #include <colorspace_fragment>
      }`,
  }))
}

// Sample a diffuse core and lobes with a nodal plane. The cloud is a stylized
// density illustration, not an electron following a prescribed orbit.
function density() {
  const data = []
  for (let i = 0; i < 18000; i++) data.push(seed(i + 28), seed(i * 19 + 330), seed(i * 11 + 1714))
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(data, 3))
  const points = new T.Points(g, new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color() }, time: { value: 0 }, opacity: { value: 1 }, size: { value: 1 }, dust: { value: 0 } },
    transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: `
      uniform float time,size,dust;
      varying float intensity;
      void main(){
        float a=6.283185*position.x+time*(.21+position.z*.11);
        float b=position.y*2.-1.;
        float r=sqrt(1.-b*b);
        float f=position.z;
        vec3 dir=vec3(r*cos(a),b,r*sin(a));
        float lobe=abs(2.*dir.x*dir.y);
        float shell=.72+1.6*pow(lobe,.65);
        float d=shell*(.43+.58*pow(f,.4));
        if(f<.25)d=.68+f*7.;
        d*=1.+.055*sin(7.*a+time*1.4+b*5.);
        // A spread in ejecta speeds gives gold its expanding dust front.
        d+=dust*(.32+2.6*f*f);
        vec3 point=d*dir;
        vec4 p=modelViewMatrix*vec4(point,1.);
        gl_Position=projectionMatrix*p;
        float hot=pow(fract(position.x*37.81),8.);
        intensity=.14+.25*f+.55*hot;
        gl_PointSize=clamp(size*(1.1+2.7*hot)/(-p.z),1.,7.);
      }`,
    fragmentShader: `
      varying float intensity;
      uniform vec3 tint;
      uniform float opacity;
      void main(){
        vec2 d=gl_PointCoord*2.-1.;
        float a=max(0.,1.-dot(d,d));
        gl_FragColor=vec4(mix(tint,vec3(1.),intensity*.15),a*a*intensity*opacity);
        #include <colorspace_fragment>
      }`,
  }))
  points.frustumCulled = false
  return points
}

// Californium receives two pulsed neutron streams. At impact their samples
// spread into two successive blue wavefronts along the detector barrel.
function neutronStreams() {
  const data = []
  for (let i = 0; i < 9600; i++) data.push(seed(i + 8), seed(i * 7), i % 2 ? 1 : -1)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(data, 3))
  const points = new T.Points(geometry, new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, post: { value: -1 }, target: { value: 0 }, size: { value: 1 } },
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      uniform float time,post,target,size;
      varying float power;
      void main(){
        float u=position.x, s=position.z, noise=position.y-.5;
        float a=6.283185*u;
        float scatter=noise*noise;
        vec3 point;
        if(post<0.){
          float arc=sin(3.141593*u);
          float angle=1.3*a+time*3.2;
          float r=arc*(.96+noise*.12)+scatter*.65;
          point=vec3(mix(target,2.38*s,u),s*r*cos(angle),r*sin(angle));
          float packet=pow(.5+.5*cos(3.*a+time*11.),5.);
          power=(.23+.72*packet)*(1.-scatter*3.7);
        }else{
          float age=(post-(s>0.?175.:0.))/910.;
          float r=.65+2.55*age+scatter*.65;
          point=vec3(cos(a)*r,sin(a)*r*.72,.65*sin(a)*r+noise*.24);
          power=age<0.?0.:(1.-smoothstep(.42,1.,age))*(1.-scatter*3.8)*.72;
        }
        vec4 p=modelViewMatrix*vec4(point,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(size*(1.7+2.6*power)/(-p.z),1.5,9.);
      }`,
    fragmentShader: `
      varying float power;
      void main(){
        vec2 d=gl_PointCoord*2.-1.;
        float edge=max(0.,1.-dot(d,d));
        gl_FragColor=vec4(.015,.44+.5*power,1.,power*edge*edge);
        #include <colorspace_fragment>
      }`,
  }))
  points.frustumCulled = false
  return points
}

export class Effects {
  private beam = beamline()
  private feeds = Array.from({ length: 3 }, () => beamline(true))
  private cloud = density()
  private neutrons = neutronStreams()
  private trails = trajectories()
  private mouths = [-1, 1].map(side => {
    const lamp = glow(0xbdedff, 2.65)
    lamp.position.x = side * 2.31
    return lamp
  })
  private hits = deposits.map(({end}) => {
    const hit = glow(0xffb556, 1.88)
    hit.position.copy(end).multiplyScalar(0.96)
    return hit
  })
  constructor(scene: T.Scene) {
    scene.add(this.beam, ...this.feeds, this.neutrons, this.cloud, this.trails, ...this.mouths, ...this.hits)
  }
  resize(height: number, high: boolean) {
    this.trails.material.uniforms.width.value = Math.max(0.0029, 3.75 / height)
    this.neutrons.material.uniforms.size.value = height * 0.018
    this.neutrons.geometry.setDrawRange(0, high ? 9600 : 4800)
    this.cloud.material.uniforms.size.value = height * 0.017
    this.cloud.geometry.setDrawRange(0, high ? 18000 : 7800)
  }
  update(e: Engine, t: number, event: EventLight, inputs: readonly T.Object3D[]) {
    const {post, intensity, tint} = event
    const idle = e.phase === 'idle'
    const beam = this.beam.material.uniforms
    beam.time.value = t
    beam.tint.value.copy(tint)
    beam.power.value = e.final ? 0.12 : post >= 0 ? 0.22 : 0.47 + intensity * 0.81
    // Each alpha is off the main axis. Follow its actual centre, including
    // jitter, and retire the first two streams when beryllium forms.
    const triple = e.stage === 2
    this.beam.visible = !triple
    this.feeds.forEach((feed, i) => {
      feed.visible = triple && inputs[i].visible && e.phase !== 'failure'
      if (!feed.visible) return
      const { x, y } = inputs[i].position
      const length = Math.hypot(x, y)
      feed.rotation.z = Math.atan2(y, x)
      feed.scale.x = length
      const uniforms = feed.material.uniforms
      uniforms.time.value = t
      uniforms.tint.value.copy(tint)
      uniforms.power.value = beam.power.value * 0.88 * smooth(length / 0.55)
    })
    for (const lamp of this.mouths) {
      lamp.material.uniforms.tint.value.copy(tint)
      lamp.material.uniforms.power.value = beam.power.value * (triple ? 0.07 : 0.92)
    }
    this.neutrons.visible = e.stage === 8 && (e.active !== null || e.phase === 'fusion')
    if (this.neutrons.visible) {
      const flow = this.neutrons.material.uniforms
      flow.target.value = inputs[0].position.x
      flow.time.value = t
      flow.post.value = post
    }
    const cloud = this.cloud
    cloud.visible = idle || event.compression > 0 || post >= 0 || e.phase === 'field' || e.phase === 'rescue'
    cloud.rotation.set(0.3 + Math.sin(t * 0.31) * 0.34, t * 0.13, 0.37 + t * 0.09)
    const imploding = event.compression > 0
    const gold = post >= 0 && e.stage === 6
    cloud.scale.setScalar(imploding ? 1.52 - event.compression * 1.44
      : idle ? 1 : post >= 0 ? 0.38 + Math.min(post / 680, 0.56) : 1 - e.angle(1) / 550)
    cloud.material.uniforms.dust.value = gold ? 1 - Math.exp(-post / 440) : 0
    cloud.material.uniforms.time.value = t
    cloud.material.uniforms.tint.value.copy(tint)
    cloud.material.uniforms.opacity.value = imploding ? 1.5 : idle ? 1 : post < 0 ? 0.32
      : gold ? 2.25 * (1 - smooth((post - 810) / 420)) : 0.48
    this.trails.visible = post >= 0
    this.trails.material.uniforms.angle.value = e.stage * 2.4
    this.trails.material.uniforms.post.value = post
    this.trails.material.uniforms.tint.value.copy(tint)
    this.hits.forEach((lamp, i) => {
      const age = post - deposits[i].arrival
      lamp.visible = age >= 0
      lamp.material.uniforms.tint.value.setHex(deposits[i].neutron ? 0x26b6ff : 0xff9309)
      lamp.material.uniforms.power.value = 1.1 * Math.exp(-age / 345)
    })
  }
}
