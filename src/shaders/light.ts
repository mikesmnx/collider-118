import * as T from 'three'

// Screen-facing additive light scatter, anchored at a point in the chamber.
export function glow(color: number, width: number, height = width) {
  const mat = new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color(color) }, power: { value: 1 } },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
      varying vec2 coord;
      void main(){
        coord=uv*2.-1.;
        vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.);
        c.xy+=position.xy*vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));
        gl_Position=projectionMatrix*c;
      }`,
    fragmentShader: `
      varying vec2 coord;
      uniform vec3 tint;
      uniform float power;
      void main(){
        float r=length(coord);
        float a=pow(max(0.,1.-r),3.)/(1.+r*r*14.);
        gl_FragColor=vec4(tint,clamp(a*power,0.,1.));
        #include <colorspace_fragment>
      }`,
  })
  return new T.Mesh(new T.PlaneGeometry(width, height), mat)
}

export function nuclearMaterial() {
  return new T.ShaderMaterial({
    uniforms: { heat: { value: 0 }, time: { value: 0 }, tint: { value: new T.Color() } },
    vertexShader: `
    varying vec3 N,C,V,P;
    void main(){
      vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);
      V=-p.xyz;
      mat3 m=mat3(instanceMatrix);
      vec3 scale2=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
      N=normalMatrix*m*(normal/scale2);
      P=position+instanceMatrix[3].xyz*.23;
      C=instanceColor;
      gl_Position=projectionMatrix*p;
    }`,
    fragmentShader: `
    varying vec3 N,C,V,P;
    uniform float heat,time;
    uniform vec3 tint;
    void main(){
      vec3 n=normalize(N),v=normalize(V);
      float edge=1.-clamp(dot(n,v),0.,1.);
      vec3 p=P*3.1;
      p+=.47*sin(p.yzx*1.77+time*.67)+.17*cos(p.zxy*4.3-time*.55);
      float flow=sin(p.x+cos(p.y*2.))+sin(p.z+p.y)+.38*cos(p.x*3.+p.z*2.);
      float filament=.095/(.09+abs(flow));
      float veins=.09/(.12+abs(sin(3.2*flow+p.z+sin(5.*p.y))));
      vec3 plasma=mix(C,tint,.09);
      float fresnel=pow(edge,1.9);
      float hot=filament*filament*2.7+.17*veins*veins+.035*abs(flow);
      vec3 col=plasma*(.016+hot+.16*edge+1.85*fresnel)*(1.+heat);
      col+=mix(plasma,vec3(1.),.32)*(1.8*pow(edge,6.)+pow(filament,6.)+heat*.055);
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
}

export function casing() {
  return new T.ShaderMaterial({
    uniforms: {
      flux: { value: 0 }, flash: { value: 0 }, tint: { value: new T.Color() },
      wave: { value: new T.Vector2() },
    },
    vertexShader: `
      varying vec3 P,N,C;
      void main(){
        mat4 m=modelMatrix*instanceMatrix;
        vec4 p=m*vec4(position,1.);
        P=p.xyz; N=normalize(mat3(m)*normal); C=instanceColor;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader: `
      varying vec3 P,N,C;
      uniform float flux,flash;
      uniform vec2 wave;
      uniform vec3 tint;
      void main(){
        vec3 n=normalize(N),v=normalize(cameraPosition-P),r=reflect(-v,n);
        vec3 source=-P;
        source.x+=clamp(P.x,-2.36,2.36);
        float facing=max(0.,dot(n,normalize(source)));
        float core=max(0.,dot(n,normalize(-P)));
        float d2=dot(source,source);
        float falloff=1./(1.+d2*.4);
        float back=smoothstep(-4.5,1.8,P.z);
        float rim=pow(1.-clamp(dot(v,n),0.,1.),3.);
        float key=pow(max(0.,1.-abs(r.y-.5)),9.)+.36*pow(max(0.,1.-abs(r.z+.3)),18.);
        float brush=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
        float cut=.33+.67*pow(abs(sin(atan(P.z,P.y)*4.+.45)),3.);
        float sky=.12+.48*max(n.y,0.)+.19*max(n.z,0.);
        vec3 metal=min(C,vec3(.39))*(.84+brush*.16);
        vec3 light=vec3(.78,.89,1.)*(sky+key*.62+rim*.46)*(.22+.78*back)*cut;
        vec3 col=metal*light;
        float beam=falloff*(.18+facing*1.6+pow(max(0.,dot(r,normalize(source))),12.)*3.);
        float bounce=flash*(.42+.9*core)*7./(1.+dot(P,P));
        col+=tint*(metal+.046)*(flux*beam+bounce);
        // A spherical front follows the actual shape of the instrument.
        // A second reflection in gold marks two perfect locks.
        if(wave.x>0.){
          float behind=wave.x-length(P);
          float band=1.-smoothstep(0.,.75,abs(behind));
          float echo=wave.y*(1.-smoothstep(0.,.46,abs(behind-1.42)));
          vec3 lightWave=tint*band+vec3(1.,.57,.09)*echo;
          col+=lightWave*(metal+.045)*(.45+core+rim)*(1.-smoothstep(5.,10.,wave.x))*2.4;
        }
        col+=max(C-.39,vec3(0.))*.44;
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}
