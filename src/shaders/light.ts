import * as T from 'three'

const uvVertex = `
varying vec2 vUv;
void main(){
 vUv=uv;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
export function glow(color: number, width: number, height = width, ring = false) {
  const mat = new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color(color) }, power: { value: 1 }, ring: { value: ring } },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: uvVertex,
    fragmentShader: `
    varying vec2 vUv;
    uniform vec3 tint;
    uniform float power;
    uniform bool ring;
    void main(){
      float r=length(vUv*2.-1.);
      float d=max(0.,1.-r);
      float a=ring ? exp(-abs(r-.84)*110.)+.23*exp(-abs(r-.84)*19.) : d*d*(.35+2.*d*d+4.*pow(d,16.));
      gl_FragColor=vec4(tint,clamp(a*power,0.,1.));
      #include <colorspace_fragment>
    }`,
  })
  return new T.Mesh(new T.PlaneGeometry(width, height), mat)
}

export function nuclearMaterial() {
  return new T.ShaderMaterial({
    uniforms: { heat: { value: 0 }, metal: { value: new T.Color() }, coat: { value: 0 } },
    vertexShader: `
    varying vec3 N,C,V;
    void main(){
      vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
      V=-p.xyz;
      N=normalMatrix*mat3(instanceMatrix)*normal;
      C=instanceColor;
      gl_Position=projectionMatrix*p;
    }`,
    fragmentShader: `
    varying vec3 N,C,V;
    uniform float heat,coat;
    uniform vec3 metal;
    vec3 thermal(float t){
      return mix(mix(vec3(.35,.008,.001),vec3(1.,.24,.015),smoothstep(.0,.6,t)),
        vec3(.52,.85,1.),smoothstep(.55,1.,t));
    }
    void main(){
      vec3 n=normalize(N),v=normalize(V),r=reflect(-v,n);
      float h=max(0.,dot(n,normalize(vec3(-.5,.75,.6))));
      float edge=pow(1.-max(0.,dot(n,v)),2.3);
      float gloss=pow(max(0.,dot(r,normalize(vec3(-.38,.8,.42)))),24.);
      vec3 col=mix(C,metal,coat);
      col=col*(.095+1.19*h+.73*edge)+mix(col,vec3(.5,.8,1.),.46)*edge*1.24;
      col+=vec3(.95,.97,1.)*gloss*2.7;
      col+=vec3(.24,.57,1.)*pow(max(0.,dot(r,normalize(vec3(.9,-.3,-.25)))),13.)*1.8;
      col+=thermal(heat)*heat*(.34+2.6*edge);
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
}

// Brushed casing, with strip lights reflected across the curved vacuum barrel.
export function casing() {
  return new T.ShaderMaterial({
    uniforms: { flux: { value: 0.3 }, tint: { value: new T.Color(0x56bfff) } },
    vertexShader: `
 varying vec3 P,N,C;
 void main(){
  vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);
  P=p.xyz; N=normalize(mat3(modelMatrix*instanceMatrix)*normal); C=instanceColor;
  gl_Position=projectionMatrix*viewMatrix*p;
 }`,
    fragmentShader: `
 varying vec3 P,N,C;
 uniform float flux;
 uniform vec3 tint;
 void main(){
  vec3 n=normalize(N),v=normalize(cameraPosition-P),r=reflect(-v,n);
  float a=atan(P.y,P.x);
  float blade=pow(abs(cos(a*6.)),12.);
  float sheen=pow(max(0.,1.-abs(r.y-.42)),12.)+.56*pow(1.-abs(r.x+.36)*.65,14.);
  float radiance=max(0.,dot(n,normalize(vec3(-P.xy,1.3))));
  float brush=fract(sin(dot(floor(vec2(length(P.xy)*300.,P.z*300.)),vec2(34.56,71.12)))*1248.5);
  vec3 c=C*(.055+.065*brush+.16*blade+.15*max(n.y,0.)+1.25*sheen+.6*radiance);
  c+=mix(vec3(.12,.48,.9),tint,.27)*pow(radiance,4.)*(.06+.34*blade)*(.65+flux);
  c*=smoothstep(-6.,-1.,P.z)*.92+.08;
  float seams=pow(abs(cos(a*12.)),4.);
  c*=vec3(.69,.76,.9)*(.38+.6*seams+.38*blade);
  c+=C*pow(abs(sin(a*12.)),18.)*.47*(.7+flux);
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`,
  })
}

export function viewport() {
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec3 N;void main(){N=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 N;void main(){vec3 n=normalize(N);
  float f=pow(1.-abs(n.z),2.)*(.15+.45*max(n.y,0.));
  gl_FragColor=vec4(.35,.7,1.,f);}`,
  })
  return new T.Mesh(new T.SphereGeometry(3, 72, 32, 0, Math.PI * 2, 0, Math.PI), m)
}
