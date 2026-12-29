// The opening scene in real 3D, drawn on the same small pixel grid as the rest of the page.
//   Instancing    every ship and tower is one cube, drawn many times. The ships are built from the pixel art in gate.js.
//   PBR           metal, paint and cloth share one lighting model (GGX), with a sun, a fill light, a sky and four moving lights.
//   Normal maps   made in code: panel seams and scratches on the deck, craters on the planets, relief on the hero.
//   Alpha maps    cut out the hero, the planet's rings and the shield's honeycomb.
//   Shadow map    the sun's view of the scene, so the hero and the ships throw shadows on the deck.
//   Reflection    the scene is drawn once more upside down, and the polished deck shows it.
// If the browser has no WebGL2, this returns null and gate.js draws its flat version.
const World = (() => {
  const A = -0.22, K = 0.45, HZ = 7 / K; // the slant of the view, and how far forward the hero stands
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
uniform vec4 uView; uniform float uFar; uniform int uPass; uniform mat4 uSun; uniform float uTime;
const vec3 L=normalize(vec3(.5,.7,-.42)), FILL=normalize(vec3(-.35,.35,.87));
`;
  const PROJ = `vec4 place(vec3 p){ if(uPass==1) return uSun*vec4(p,1.);
  float m=uView.w, z=uFar>.5?0.:p.z; float sx=p.x+${A.toFixed(3)}*z, sy=uView.z-p.y*m+${K.toFixed(3)}*z;
  return vec4(sx/uView.x*2.-1., 1.-sy/uView.y*2., uFar>.5?.98-p.z*.0001:-p.z/400., 1.); }
`;
  const LIGHT = `uniform sampler2DShadow uShade; uniform vec4 uLamp[4]; uniform vec3 uLampC[4]; out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
vec3 sky(vec3 d,float r){ float up=d.y*.5+.5; vec3 c=mix(vec3(.012,.03,.022),vec3(.05,.16,.11),smoothstep(.1,1.,up)); float s=mix(60.,3.,r);
  c+=vec3(.9,.62,.22)*pow(max(dot(d,normalize(vec3(.75,.5,-.42))),0.),s)*mix(1.6,.25,r); c+=vec3(.12,.5,.34)*pow(max(dot(d,normalize(vec3(.4,-.05,-.9))),0.),s*.4)*.7; c+=vec3(.5,.75,.68)*pow(max(dot(d,normalize(vec3(-.3,.75,.6))),0.),s*.6)*.16; return c; }
vec3 lobe(vec3 n,vec3 v,vec3 l,vec3 base,vec3 f0,float metal,float rough){ float nl=max(dot(n,l),0.); if(nl<=0.) return vec3(0); vec3 h=normalize(v+l); float a=rough*rough,a2=a*a,nh=max(dot(n,h),0.),nv=max(dot(n,v),.05),vh=max(dot(v,h),0.);
  float d=nh*nh*(a2-1.)+1.; float D=a2/(3.1416*d*d); float k=(rough+1.)*(rough+1.)/8.; float G=(nl/(nl*(1.-k)+k))*(nv/(nv*(1.-k)+k)); vec3 F=f0+(1.-f0)*pow(1.-vh,5.);
  return ((1.-F)*(1.-metal)*base/3.1416+min(D*G/(4.*nl*nv+1e-3),12.)*F)*nl; }
float shade(vec3 p,vec3 n){ vec4 s=uSun*vec4(p+n*1.2,1.); s.xyz=s.xyz*.5+.5; if(any(lessThan(s.xyz,vec3(0)))||any(greaterThan(s.xyz,vec3(1)))) return 1.; float t=0.; for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) t+=texture(uShade,vec3(s.xy+vec2(i,j)/1024.,s.z-.003)); return t/9.; }
vec3 eye(){ return normalize(vec3(${(-A).toFixed(3)},${K.toFixed(3)}*uView.w,1.)); }
vec3 light(vec3 p,vec3 n,vec3 base,float metal,float rough,vec3 glow,float dim){ vec3 v=eye(),f0=mix(vec3(.04),base,metal); float sh=dim>.5?shade(p,n):1.;
  vec3 c=lobe(n,v,L,base,f0,metal,rough)*vec3(1.,.92,.78)*5.4*sh+lobe(n,v,FILL,base,f0,metal,rough)*vec3(.84,.96,.92)*3.1;
  for(int i=0;i<4;i++){ vec3 q=uLamp[i].xyz-p; float d2=dot(q,q); c+=lobe(n,v,normalize(q),base,f0,metal,rough)*uLampC[i]*uLamp[i].w*900./(d2+160.); }
  vec3 F=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-max(dot(n,v),0.),5.); return c+sky(reflect(-v,n),rough)*F*1.3+sky(n,1.)*base*(1.-metal)*1.5+glow; }
float bayer(){ ivec2 q=ivec2(gl_FragCoord.xy)&3; int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[q.y*4+q.x])+.5)/16.; }
vec3 film(vec3 c){ c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2)); return floor(c*22.+bayer())/22.; } // few tones, dithered, so it still reads as pixel art
`;
  const SRC = {
    box: [`layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 iAt; layout(location=3) in vec3 iSize; layout(location=4) in vec3 iTint; layout(location=5) in vec3 iStuff;
uniform vec4 uPose; out vec3 vP,vN,vC,vM; void main(){ vec3 p=aP*iSize+iAt,n=aN; float c=cos(uPose.w),s=sin(uPose.w); p.yz=mat2(c,s,-s,c)*p.yz; n.yz=mat2(c,s,-s,c)*n.yz; p+=uPose.xyz; vP=p; vN=n; vC=iTint; vM=iStuff; gl_Position=place(p); }`,
    `in vec3 vP,vN,vC,vM; uniform float uGone; void main(){ if(uGone>hash(floor(gl_FragCoord.xy)+7.)) discard; vec3 b=lin(vC); o=vec4(film(light(vP,normalize(vN),b,vM.x,vM.y,b*vM.z,1.)),1.); }`],
    hero: [`uniform vec4 uPose; out vec3 vP; out vec2 vU; void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1); vec3 p=uPose.xyz+vec3(q*64.,0.); vP=p; vU=vec2((q.x*64.+uPose.w*64.)/256.,1.-q.y); gl_Position=place(p); }`,
    `in vec3 vP; in vec2 vU; uniform sampler2D uArt,uRelief; void main(){ vec4 t=texture(uArt,vU); if(t.a<.5) discard; if(uPass==1){ o=vec4(1); return; } vec4 r=texture(uRelief,vU); vec3 n=normalize(r.xyz*2.-1.); vec3 b=lin(t.rgb);
 o=vec4(film(light(vP,n,b*1.25,r.a*.55,mix(.75,.36,r.a),b*.34,0.)),1.); }`],
    ball: [`uniform vec4 uPose; out vec2 vU; out vec3 vP; void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vU=q; vP=uPose.xyz+vec3(q*uPose.w,0.); gl_Position=place(vP); }`,
    `in vec2 vU; in vec3 vP; uniform int uKind; uniform vec4 uPose; float land(vec3 n){ vec2 q=vec2(atan(n.x,n.z)*3.+uTime*.01,n.y*5.); return uKind==1?noise(q*vec2(1.,3.))*.5+noise(q*vec2(3.,9.))*.3:noise(q*2.)*.6+noise(q*5.)*.3; }
 void main(){ float d=dot(vU,vU); if(d>1.) discard; vec3 n=vec3(vU,sqrt(1.-d)); float h=land(n),e=.05; vec3 g=vec3(land(normalize(n+vec3(e,0,0)))-h,land(normalize(n+vec3(0,e,0)))-h,0.)/e; vec3 m=normalize(n-g*(uKind==1?.05:.16));
 vec3 a=uKind==1?mix(vec3(.62,.42,.14),vec3(.96,.8,.46),smoothstep(.25,.65,h+.18*sin(n.y*17.))):uKind==2?mix(vec3(.36,.42,.4),vec3(.78,.84,.8),h):mix(vec3(.05,.24,.17),vec3(.3,.6,.42),smoothstep(.3,.62,h));
 vec3 s=normalize(vec3(.62,.62,.42)); float band=uKind==1?1.-.6*smoothstep(.09,.0,abs(n.y*.9-n.x*.34+.16)):1.; vec3 b=lin(a); vec3 v=vec3(0,0,1); vec3 c=lobe(m,v,s,b,vec3(.04),0.,.7)*vec3(1.,.93,.8)*(uKind==0?1.9:3.8)*band+b*.035; c+=vec3(.12,.5,.33)*pow(1.-n.z,3.)*max(dot(n,s)+.25,0.)*(uKind==0?1.4:.0); o=vec4(film(c),1.); }`],
    rings: [`uniform vec4 uPose; out vec2 vU; void main(){ vec2 q=(vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.)*2.1; vU=q; float r=uPose.w; vec3 p=uPose.xyz+vec3(q.x*r+q.y*r*.0,q.y*r*.27-q.x*r*.34,-q.y*r*4.); gl_Position=place(p); }`,
    `in vec2 vU; void main(){ float d=length(vU); if(d<1.38||d>2.08) discard; float a=.35+.65*smoothstep(.3,.7,noise(vec2(d*16.,3.))); a*=smoothstep(.0,.04,abs(d-1.8)); if(a<bayer()) discard; vec2 s=normalize(vec2(.8,.35)); float dark=dot(vU,s)<0.&&abs(vU.x*s.y-vU.y*s.x)<1.?.22:1.; o=vec4(film(lin(mix(vec3(.6,.4,.12),vec3(.98,.82,.45),noise(vec2(d*9.,1.))))*1.5*dark),1.); }`],
    deck: [`uniform float uDeep; out vec3 vP; void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1); vP=vec3(mix(-40.,uView.x+60.,q.x),0.,q.y*uDeep); gl_Position=place(vP); }`,
    `in vec3 vP; uniform sampler2D uMirror; uniform float uStep;
 float relief(vec2 p){ vec2 c=vec2(26.,22.),f=mod(p,c); vec2 e=min(f,c-f); float seam=smoothstep(0.,1.6,min(e.x,e.y)); float inset=smoothstep(4.,5.2,e.x)*smoothstep(6.,7.2,e.y); float bolt=smoothstep(1.7,.6,length(e-vec2(3.2,3.2))); return seam*1.5-inset*.7+bolt*.9+noise(p*vec2(.5,3.))*.16; }
 void main(){ vec2 p=vP.xz; float h=relief(p),e=.6; vec3 n=normalize(vec3(h-relief(p+vec2(e,0.)),1.5,h-relief(p+vec2(0.,e)))); vec2 cell=floor(p/vec2(26.,22.)); float wear=noise(p*vec2(.12,.5)); float rough=mix(.16,.42,wear)+.12*hash(cell); vec3 b=mix(vec3(.13,.18,.165),vec3(.2,.26,.24),hash(cell+3.)); vec3 v=eye();
 vec2 at=gl_FragCoord.xy/uView.xy+n.xz*vec2(.012,.03); vec3 m=vec3(0); float w=0.; for(int i=-2;i<=2;i++){ float k=1.-abs(float(i))*.28; m+=k*texture(uMirror,at+vec2(float(i)*rough*3.,abs(float(i))*rough*2.)/uView.xy).rgb; w+=k; } m=pow(m/w,vec3(2.2));
 vec3 f=mix(vec3(.05),b,.6); f+=(1.-f)*pow(1.-max(dot(n,v),0.),4.); vec3 c=light(vec3(vP.x,0.,vP.z),n,b*.5,.35,rough+.2,vec3(0.),1.)*.5+m*(.34+f*.9)*(1.-rough*.6); c*=mix(.72,1.,smoothstep(0.,1.4,min(mod(p.x,26.),26.-mod(p.x,26.)))); if(vP.z<2.6) c+=vec3(.16,.22,.2); o=vec4(film(c),1.); }`],
    sky: [`out vec2 vU; void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1); vU=vec2(q.x,1.-q.y); gl_Position=vec4(q*2.-1.,.999,1.); }`,
    `in vec2 vU; uniform sampler2D uArt; void main(){ vec2 u=vU; if(uView.w<0.) u.y=2.*uView.z/uView.y-u.y; o=vec4(texture(uArt,u).rgb,1.); }`],
    shield: [`uniform float uDeep,uBend; out vec2 vU; void main(){ float y=float(gl_VertexID>>1)/40.*(uView.z-5.); float z=float(gl_VertexID&1)*uDeep; float x=uPassX(y); vU=vec2(z,y); gl_Position=place(vec3(x,y,z)); }`,
    `in vec2 vU; uniform vec4 uHit[6]; float comb(vec2 p){ p/=8.; vec2 s=vec2(1.,1.732); vec2 a=mod(p,s)-s*.5,b=mod(p-s*.5,s)-s*.5; vec2 g=dot(a,a)<dot(b,b)?a:b; g=abs(g); return max(dot(g,normalize(s)),g.x); }
 void main(){ float e=smoothstep(.37,.47,comb(vec2(vU.x*.3,vU.y-vU.x*.45))); float sweep=pow(fract(vU.y/64.-uTime*.35),6.); vec3 c=vec3(.1,.5,.33)*(e*(.3+.8*sweep)+.05)+vec3(.12,.5,.34)*smoothstep(3.,0.,vU.x)*.8; float a=1.; for(int i=0;i<6;i++){ if(uHit[i].w<=0.) continue; float d=length(vec2((vU.x-8.)*.7,vU.y-uHit[i].x)),r=(1.-uHit[i].w)*46.+6.; float k=uHit[i].w*(smoothstep(9.,0.,abs(d-r))+smoothstep(r,0.,d)*.5); c+=(uHit[i].y>.5?vec3(1.,.22,.16):vec3(.45,1.,.75))*k*(.35+e); } c*=mix(1.,.25,vU.x/80.); c=floor(c*14.+bayer())/14.; o=vec4(c,1.); }`]
  };
  SRC.shield[0] = SRC.shield[0].replace('out vec2 vU;', 'out vec2 vU; uniform float uAt; float uPassX(float y){ return uAt+uBend*sin(3.14159*clamp((uView.z-y)/uView.z,0.,1.)); }');

  function make() {
    const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!gl) return null;
    const progs = {}, build = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
    for (const [k, [v, f]] of Object.entries(SRC)) { const p = gl.createProgram(); gl.attachShader(p, build(gl.VERTEX_SHADER, HEAD + PROJ + v)); gl.attachShader(p, build(gl.FRAGMENT_SHADER, HEAD + LIGHT + f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(k + gl.getProgramInfoLog(p)); const at = {}; progs[k] = { p, u: n => n in at ? at[n] : at[n] = gl.getUniformLocation(p, n) }; }
    const tex = (w, h, data, inner = gl.RGBA8, fmt = gl.RGBA, type = gl.UNSIGNED_BYTE, filter = gl.NEAREST) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); if (data instanceof HTMLElement) gl.texImage2D(gl.TEXTURE_2D, 0, inner, fmt, type, data); else gl.texImage2D(gl.TEXTURE_2D, 0, inner, w, h, 0, fmt, type, data || null); for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, q, filter); for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, q, gl.CLAMP_TO_EDGE); return t; };
    // the sun's depth picture
    const N = 1024, sunTex = tex(N, N, null, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    const sunFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, sunFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sunTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    const blank = tex(1, 1, null, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    // one cube, shared by everything built from cubes
    const cube = []; for (const [n, u, v] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) cube.push(...[0, 1, 2].map(i => (n[i] + u[i] * a + v[i] * b) / 2), ...n);
    const cubeBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, cubeBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cube), gl.STATIC_DRAW); const bare = gl.createVertexArray();
    const crowd = list => { const vao = gl.createVertexArray(), buf = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, cubeBuf); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); } gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 3, gl.FLOAT, false, 48, i * 12); gl.vertexAttribDivisor(2 + i, 1); } gl.bindVertexArray(null); return { vao, buf, n: list.length / 12 }; };
    const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
    // what each letter in the pixel art is made of: metal, roughness, glow
    const STUFF = { k: [0.6, 0.5, 0], w: [0.15, 0.4, 0], i: [0.95, 0.3, 0], d: [0.95, 0.42, 0], g: [0.2, 0.45, 0.25], m: [0, 0.5, 2.2], y: [0, 0.4, 2.4], r: [0.1, 0.7, 0.4], R: [0.1, 0.7, 0.45] }, fleet = new Map();
    // Turn a flat drawing into a hull: the further a pixel is from the outline, the thicker it gets.
    const hull = (rows, inks) => { const h = rows.length, w = rows[0].length, solid = (x, y) => rows[y] && rows[y][x] && rows[y][x] !== '.', out = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!solid(x, y)) continue; let d = 1; while (d < 6 && solid(x - d, y) && solid(x + d, y) && solid(x, y - d) && solid(x, y + d)) d++; const q = rows[y][x], c = q === 'k' ? [0.1, 0.15, 0.13] : rgb(inks[q]); out.push(x + 0.5 - w / 2, h / 2 - y - 0.5, 0, 1, 1, d * 2.6 - 1.2, ...c, ...STUFF[q]); } return crowd(out); };
    let W = 1, H = 1, floor = 1, gx = 1, wide = true, deep = 60, sunM = new Float32Array(16), base = null, mirror = null, skyT = null, art = null, relief = null, dead = false, globes = [];
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); dead = true; });

    function hero(img) { // read the sprite's shape and shading, and make its normal map from them
      const w = img.naturalWidth, h = img.naturalHeight, k = document.createElement('canvas'); k.width = w; k.height = h; const q = k.getContext('2d', { willReadFrequently: true }); q.drawImage(img, 0, 0); const d = q.getImageData(0, 0, w, h).data, at = (x, y) => (y * w + x) * 4, full = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[at(x, y) + 3] > 127, up = new Float32Array(w * h), out = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!full(x, y)) continue; let r = 1; while (r < 7 && full(x - r, y) && full(x + r, y) && full(x, y - r) && full(x, y + r)) r++; const i = at(x, y); up[y * w + x] = Math.sqrt(r) * 1.5 + (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255 * 2; }
      const g = (x, y, f) => full(x, y) ? up[y * w + x] : f - 1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = at(x, y), f = up[y * w + x], nx = (g(x - 1, y, f) - g(x + 1, y, f)) * 0.42, ny = (g(x, y + 1, f) - g(x, y - 1, f)) * 0.42, m = Math.hypot(nx, ny, 1), hi = Math.max(d[i], d[i + 1], d[i + 2]), lo = Math.min(d[i], d[i + 1], d[i + 2]); out[i] = (nx / m * 0.5 + 0.5) * 255; out[i + 1] = (ny / m * 0.5 + 0.5) * 255; out[i + 2] = (1 / m * 0.5 + 0.5) * 255; out[i + 3] = hi > 60 && (hi - lo) / hi < 0.3 ? 255 : 0; } // grey pixels are armor
      art = tex(w, h, k); relief = tex(w, h, out);
    }
    function resize(o) {
      ({ W, H, floor, gx, wide } = o); canvas.width = W; canvas.height = H; deep = (H - floor) / K + 2;
      for (const t of [mirror?.t, skyT]) if (t) gl.deleteTexture(t); if (mirror) { gl.deleteFramebuffer(mirror.f); gl.deleteRenderbuffer(mirror.r); } skyT = tex(W, H, o.sky);
      const t = tex(W, H, null, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR), f = gl.createFramebuffer(), r = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); mirror = { t, f, r };
      // the station behind him, grown from a seed: towers, windows, masts, pipes along the deck, and the shield's emitter
      let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, list = [], add = (x, y, z, w, h, d, c, m) => list.push(x + w / 2, y + h / 2, z, w, h, d, ...rgb(c), ...m), STEEL = [0.55, 0.55, 0], LAMP = [0, 0.5, 2], limit = gx - 14;
      for (let x = -6; x < limit; ) { const w = 9 + Math.floor(rnd() * 15), h = 7 + Math.floor(rnd() * H * (wide ? 0.115 : 0.1)), z = -8 - rnd() * 10; add(x, 0, z, w, h, 12, '#25332f', STEEL); add(x - 1, h, z, w + 2, 1, 14, '#34463f', STEEL); if (rnd() < 0.5) { add(x + 3, h, z, w - 6, 4 + Math.floor(rnd() * 5), 8, '#202d29', STEEL); } if (rnd() < 0.45) { add(x + w / 2, h, z, 1, 6, 1, '#8d9a95', STEEL); add(x + w / 2, h + 6, z, 1, 1, 1, '#e2574c', [0, 0.5, 3]); } for (let q = 4; q < h - 3; q += 5) for (let i = 3; i < w - 3; i += 4) if (rnd() < 0.3) add(x + i, q, z + 6, 2, 1, 0.6, '#e8b04a', LAMP); x += w + 1 + Math.floor(rnd() * 5); }
      const e = gx + 1; add(e - 6, 0, 8, 12, 2, 12, '#8d9a95', [0.95, 0.3, 0]); add(e - 4, 2, 8, 8, 2, 8, '#c3ccc8', [0.95, 0.25, 0]); add(e - 1, 4, 8, 3, 3, 3, '#7dffba', [0, 0.4, 2.4]);
      if (base) { gl.deleteBuffer(base.buf); gl.deleteVertexArray(base.vao); } base = crowd(list);
      // the sun looks down from the right, and its picture covers everything that can throw a shadow on the deck
      const l = [0.5, 0.7, -0.42], n = Math.hypot(...l), z = l.map(v => v / n), rx = [z[2], 0, -z[0]], rm = Math.hypot(...rx), X = rx.map(v => v / rm), Y = [z[1] * X[2] - z[2] * X[1], z[2] * X[0] - z[0] * X[2], z[0] * X[1] - z[1] * X[0]], C = [W * 0.55, floor * 0.4, 25], RX = 110, RY = Math.max(W, H) * 0.72, D = 520, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      sunM.set([X[0] / RX, Y[0] / RY, -z[0] / D, 0, X[1] / RX, Y[1] / RY, -z[1] / D, 0, X[2] / RX, Y[2] / RY, -z[2] / D, 0, -dot(X, C) / RX, -dot(Y, C) / RY, dot(z, C) / D, 1]);
      globes = [[W * (wide ? 0.86 : 0.84), (wide ? -30 : -17), wide ? 74 : 40, 0], [W * (wide ? 0.9 : 0.86), floor * (wide ? 0.8 : 0.87), wide ? 12 : 7, 1]]; if (wide) globes.push([W * 0.56, floor * 0.9, 5, 2]);
    }
    function use(k, view, pass) { const g = progs[k]; gl.useProgram(g.p); gl.uniform4f(g.u('uView'), W, H, floor, view); gl.uniform1i(g.u('uPass'), pass); gl.uniform1f(g.u('uFar'), 0); gl.uniformMatrix4fv(g.u('uSun'), false, sunM); gl.uniform1f(g.u('uTime'), S.time); if (pass !== 1) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sunTex); gl.uniform4fv(g.u('uLamp'), S.lamp); gl.uniform3fv(g.u('uLampC'), S.tint); } else { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, blank); } gl.uniform1i(g.u('uShade'), 0); return g; }
    const bind = (g, name, unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(g.u(name), unit); };
    let S = { time: 0, lamp: new Float32Array(16), tint: new Float32Array(12) };
    function things(view, pass) { // everything that stands on the deck or flies over it
      let g = use('box', view, pass); gl.uniform1f(g.u('uGone'), 0); gl.uniform4f(g.u('uPose'), 0, 0, 0, 0); gl.bindVertexArray(base.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, base.n);
      for (const s of S.ships) { let f = fleet.get(s.rows); if (!f) fleet.set(s.rows, f = hull(s.rows, S.inks)); gl.uniform1f(g.u('uGone'), s.gone); gl.uniform4f(g.u('uPose'), s.x + s.rows[0].length / 2, floor - s.y - s.rows.length / 2, 0, s.roll); gl.bindVertexArray(f.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, f.n); }
      if (art) { g = use('hero', view, pass); bind(g, 'uArt', 1, art); bind(g, 'uRelief', 2, relief); gl.uniform4f(g.u('uPose'), S.hero - 32 - A * HZ, 0, HZ, S.frame); gl.bindVertexArray(bare); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    }
    function scene(view) {
      gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(bare);
      let g = use('sky', view, 0); bind(g, 'uArt', 1, skyT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      for (const [x, y, r, k] of globes) { g = use('ball', view, 0); gl.uniform1f(g.u('uFar'), 1); gl.uniform1i(g.u('uKind'), k); gl.uniform4f(g.u('uPose'), x, y, 0, r); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); if (k === 1) { g = use('rings', view, 0); gl.uniform1f(g.u('uFar'), 1); gl.uniform4f(g.u('uPose'), x, y, 0, r); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
      things(view, 0);
    }
    function curtain(view) { const g = use('shield', view, 0); gl.uniform1f(g.u('uDeep'), deep); gl.uniform1f(g.u('uBend'), wide ? 7 : 5); gl.uniform1f(g.u('uAt'), gx); gl.uniform4fv(g.u('uHit'), S.hits); gl.bindVertexArray(bare); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 82); gl.disable(gl.BLEND); gl.depthMask(true); }
    // s: { time, hero, frame, inks, ships:[{rows,x,y,roll,gone}], lights:[{x,y,power,color}], hits:[{y,life,bad}] }, all in screen pixels
    function draw(s) {
      if (dead || !mirror) return false; const lamp = new Float32Array(16), tint = new Float32Array(12), hits = new Float32Array(24);
      s.lights.slice(0, 4).forEach((l, i) => { lamp.set([l.x - A * 12, floor - l.y + K * 12, 12, l.power], i * 4); tint.set(l.color, i * 3); }); s.hits.slice(-6).forEach((h, i) => hits.set([floor - h.y, h.bad ? 1 : 0, 0, h.life], i * 4)); S = { ...s, lamp, tint, hits };
      gl.bindFramebuffer(gl.FRAMEBUFFER, sunFb); gl.viewport(0, 0, N, N); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); things(1, 1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.f); scene(-1); curtain(-1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); scene(1); const g = use('deck', 1, 0); bind(g, 'uMirror', 1, mirror.t); gl.uniform1f(g.u('uDeep'), deep); gl.bindVertexArray(bare); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); curtain(1); return true;
    }
    return { canvas, resize, hero, draw, off() { dead = true; }, get dead() { return dead; }, drop: K * HZ };
  }
  return { make: () => { try { return make(); } catch (e) { if (typeof console !== 'undefined') console.warn('3D scene is off:', e.message); return null; } } };
})();
