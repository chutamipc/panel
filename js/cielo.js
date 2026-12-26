"use strict";
/* Mis nubes: el cielo y el vidrio.
   El cielo se pinta UNA vez (nubes con volumen, WebGL 2) y queda guardado como textura; no hay bucle de animacion.
   Cada pieza de vidrio lleva su propio lienzo, que toma de esa textura lo que tiene detras:
   nitido y doblado en el canto, desenfocado en la cara. Al desplazar solo se repinta el vidrio visible.
   Sin WebGL 2, o si el equipo lo dibuja sin tarjeta grafica (escritorio remoto, maquinas virtuales), la pagina
   usa cielos ya pintados (img/cielo-*.webp) y backdrop-filter (ver panel.css, [data-motor="css"]).
   Diseño de la luz: momentos.js. Silueta de la ciudad: ciudad.js. */
const Cielo = (() => {
  const raiz = document.documentElement;
  let gl, lienzo, ctx, taller, P = {}, vol = {}, T = {}, vista = { w: 0, h: 0 }, dpr = 1, listo = false, escena = null;
  const piezas = new Set(); const objetos = new Map();
  const CELULAR = matchMedia("(pointer: coarse)").matches;
  /* ?webgl=1 obliga a pintar aunque sea lento: para capturas y pruebas. */
  const FORZAR = new URLSearchParams(location.search).get("webgl") === "1";

  /* ============ 1. SOL, LUNA Y CLIMA ============ */
  const SALE = 6.1, SEPONE = 18.42, ALTO_MAX = 74;
  const rad = g => g * Math.PI / 180;
  function faseLunar(f) { /* 0 nueva, .5 llena */ return (((f - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / 29.530588853) % 1 + 1) % 1; }
  const CLIMAS = {
    bien: { cobertura: .36, apaga: 0, sigma: 16, lluvia: 0, rayo: 0, disco: 1 },
    aviso: { cobertura: .60, apaga: .5, sigma: 15, lluvia: 0, rayo: 0, disco: 0, capa: [1.25, 4.2, 3.4], claro: .3, crece: 1.25 },
    caido: { cobertura: .72, apaga: 1, sigma: 17, lluvia: 1, rayo: .55, disco: 0, capa: [1.0, 4.6, 3.6], claro: 0, crece: 1.45 },
    neblina: { cobertura: .5, apaga: .5, sigma: 10, lluvia: 0, rayo: 0, disco: 0, niebla: 1 },
  };
  /* Tormenta y nublado no son un filtro: cambian la luz de toda la escena */
  const NUBLADO = {
    dia: { g: ["#c3ccd2", "#a3b1bc", "#8296a8", "#647c93", "#4e6780", "#425b75"], luz: ["#eae8e4", .62], ambA: ["#8598ae", .44], ambB: ["#5c6c80", .4], bruma: "#bcc7cf", montes: ["#8b9dae", "#6f8497", "#54697d", "#405468"], techos: ["#8d919c", "#747682", "#4d5362"], cupula: ["#bdd3df", "#6f97b3", "#3d617c"], muro: ["#cdbfb2", "#7f7a7c"], ventana: "#ffe2a8", encendidas: .04 },
    noche: { g: ["#49566f", "#38455f", "#2a364f", "#1f2a41", "#172034", "#111828"], luz: ["#b9c6e0", .3], ambA: ["#3a4a70", .34], ambB: ["#28334f", .3], bruma: "#3c4964", montes: ["#33405c", "#27334d", "#1c263d", "#131b2e"], techos: ["#1f2942", "#161f35", "#0c1323"], cupula: ["#7f98c0", "#3a4f76", "#1b2745"], muro: ["#4c546c", "#212a42"], ventana: "#ffc978", encendidas: .2 },
  };
  const TORMENTA = {
    dia: { g: ["#a9b4b4", "#7f8f98", "#5c6f80", "#415468", "#2d3d50", "#1f2c3c"], luz: ["#cfd8de", .74], ambA: ["#667b92", .40], ambB: ["#2f3c4b", .34], bruma: "#7d8d9a", montes: ["#5b6d7d", "#46586a", "#334456", "#243243"], techos: ["#34444f", "#263441", "#172230"], cupula: ["#8fb2c6", "#466a84", "#22384a"], muro: ["#85807f", "#39424e"], ventana: "#ffd08a", encendidas: .22 },
    noche: { g: ["#3a4763", "#2b3650", "#1f283f", "#161d31", "#0f1525", "#090d19"], luz: ["#b8c6e6", .2], ambA: ["#35436a", .3], ambB: ["#1f2840", .3], bruma: "#2f3b57", montes: ["#27334e", "#1d273f", "#151d31", "#0e1423"], techos: ["#182138", "#11182b", "#090e1c"], cupula: ["#6a86b4", "#2e4369", "#151f38"], muro: ["#434c66", "#1a2238"], ventana: "#ffc978", encendidas: .34 },
    vidrio: { claro: false, tinta: "#f1f6fb", tinta2: "#c9d5e1", cieloTinta: "#f6fafd", cieloTinta2: "#d6e0ea", tinte: ["#8296a8", .4], velo: ["#14202e", .14], tope: .44, objeto: [.84, .86], canto: "#c2d8e6", lampo: ["#e4eef7", .8], sombra: "6, 14, 26" },
  };

  /* ============ 2. SOMBREADORES ============ */
  const VS = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv=p*.5+.5; gl_Position=vec4(p,0.,1.); }`;
  const CAB = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
in vec2 uv;
vec3 srgb(vec3 c){ c=clamp(c,0.,1.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
vec3 lineal(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
float azar(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
vec4 bic(sampler2D s,vec2 u){ vec2 r=vec2(textureSize(s,0)); u=u*r-.5; vec2 f=fract(u); u-=f; vec2 f2=f*f,f3=f2*f; vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f2+3.*f3)/6.,w2=(1.+3.*f+3.*f2-3.*f3)/6.,w3=f3/6.;
  vec2 g0=w0+w1,g1=w2+w3,h0=w1/g0-1.,h1=w3/g1+1.; return (texture(s,(u+vec2(h0.x,h0.y)+.5)/r)*g0.x+texture(s,(u+vec2(h1.x,h0.y)+.5)/r)*g1.x)*g0.y+(texture(s,(u+vec2(h0.x,h1.y)+.5)/r)*g0.x+texture(s,(u+vec2(h1.x,h1.y)+.5)/r)*g1.x)*g1.y; }
`;
  /* ruido 3D que se repite sin costura: la materia prima de las nubes */
  const FS_RUIDO = CAB + `
uniform float z; uniform int modo; out vec4 o;
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 h3(ivec3 c,int per){ c=((c%per)+per)%per; return vec3(pcg(uvec3(c)+uvec3(per*7)))*(1./4294967295.); }
float grad(vec3 x,int per){ ivec3 i=ivec3(floor(x)); vec3 f=fract(x); vec3 w=f*f*f*(f*(f*6.-15.)+10.); float r[8];
  for(int k=0;k<8;k++){ ivec3 d=ivec3(k&1,(k>>1)&1,(k>>2)&1); vec3 g=h3(i+d,per)*2.-1.; r[k]=dot(g,f-vec3(d)); }
  return mix(mix(mix(r[0],r[1],w.x),mix(r[2],r[3],w.x),w.y),mix(mix(r[4],r[5],w.x),mix(r[6],r[7],w.x),w.y),w.z); }
float wor(vec3 x,int per){ ivec3 i=ivec3(floor(x)); vec3 f=fract(x); float m=9.;
  for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){ ivec3 d=ivec3(a,b,c); vec3 q=vec3(d)+h3(i+d,per)-f; m=min(m,dot(q,q)); }
  return 1.-clamp(m,0.,1.); }
float fgrad(vec3 p,int f,int oct){ float a=1.,s=0.,n=0.; for(int i=0;i<oct;i++){ s+=a*grad(p*float(f),f); n+=a; a*=.55; f*=2; } return s/n; }
float fwor(vec3 p,int f){ return wor(p*float(f),f)*.625+wor(p*float(f*2),f*2)*.25+wor(p*float(f*4),f*4)*.125; }
void main(){ vec3 p=vec3(uv,z);
  if(modo==0){ float pe=mix(1.,fgrad(p,4,6),.5); pe=abs(pe*2.-1.); float w=fwor(p,4); float pw=w+pe*(1.-w); float suave=fgrad(p+.37,3,4)*.5+.5;
    o=vec4(pw,fwor(p,8),fwor(p,16),clamp((suave-.25)*2.,0.,1.)); }
  else o=vec4(fwor(p,2),fwor(p,4),fwor(p,8),1.); }`;

  const FS_NUBES = CAB + `
layout(location=0) out vec4 o; layout(location=1) out vec4 oRayo;
uniform sampler3D uBase,uDet; uniform vec4 uCam; /* horizonte desde abajo, focal, aspecto, centro x (todo en unidades de escena) */
uniform float uAlto; uniform vec3 uSol,uLuz,uAmbA,uAmbB,uBruma; uniform vec4 uCapa; /* base, techo, cobertura, crispado */
uniform vec4 uOpt; /* sigma, erosion, escala, distBruma */
uniform vec3 uViento,uRayoP; uniform float uJit; uniform vec4 uClaro; uniform float uAbre; uniform vec4 uTorre[7];
float remap(float v,float a,float b,float c,float d){ return c+clamp((v-a)/(b-a),0.,1.)*(d-c); }
float alt(vec3 p){ return p.y+dot(p.xz,p.xz)/12742.; }
float gClaro=1.;
vec2 cobertura(vec2 x){
  float a=texture(uBase,vec3(x*.019+uViento.xz*.019,.31)).a, b=texture(uBase,vec3(x*.057+uViento.xz*.057+.4,.77)).a;
  float c=a*.62+b*.38; c=remap(c,1.-uCapa.z-.10,1.-uCapa.z+.30,0.,1.)*gClaro; float al=mix(.32,.78,c);
  for(int i=0;i<7;i++){ if(uTorre[i].w<=0.) continue; vec2 d=(x-uTorre[i].xy)/uTorre[i].z; float g=exp(-dot(d,d)*1.6); c=max(c,g*1.05); al=max(al,uTorre[i].w*g*1.12); }
  return vec2(clamp(c,0.,1.),clamp(al,0.,1.)); }
float densidad(vec3 p,bool fino){
  float h=(alt(p)-uCapa.x)/(uCapa.y-uCapa.x); if(h<0.||h>1.) return 0.;
  vec2 ca=cobertura(p.xz); if(ca.x<=.02) return 0.;
  float hr=h/ca.y; if(hr>1.) return 0.;
  float perf=smoothstep(0.,.10,hr)*(1.-smoothstep(.35,1.,hr)*.85);
  vec3 q=(p+uViento)*uOpt.z; vec4 n=texture(uBase,q);
  float fw=n.g*.62+n.b*.38; float b=remap(n.r,-.25*(1.-fw),1.,0.,1.); b=b*.62+fw*.38;
  float d=b*perf-(1.-ca.x*.78); if(d<=0.) return 0.; d/=max(ca.x*.78,.2);
  if(fino){ vec4 e=texture(uDet,q*5.3); float e2=texture(uDet,q*17.).r; float w=e.r*.55+e.g*.3+e2*.15; w=mix(1.-w,w,smoothstep(.05,.3,hr)); d-=(1.-w)*uOpt.y*(1.-clamp(d*1.2,0.,1.)); if(d<=0.) return 0.; }
  return clamp(d*uCapa.w,0.,1.)*mix(.6,1.,hr); }
float hg(float c,float g){ float k=1.+g*g-2.*g*c; return (1.-g*g)/(k*sqrt(k))*.0796; }
void main(){
  vec2 s=vec2((uv.x-.5)*uCam.z+uCam.w,uv.y*uAlto-uCam.x); vec3 dir=normalize(vec3(s,uCam.y));
  o=vec4(0.); oRayo=vec4(0.); if(dir.y<.004) return;
  vec2 cl=(s-uClaro.xy)/uClaro.zw; gClaro=1.-exp(-dot(cl,cl)*1.1)*uAbre;
  float t0=min(uCapa.x/dir.y,80.), t1=min(uCapa.y/dir.y,t0+40.);
  float G=(t1-t0)/mix(74.,46.,clamp(dir.y*2.6,0.,1.)); float fn=G*.25;
  float j=fract(azar(gl_FragCoord.xy)+uJit*.61803399); float t=t0+G*j; int vac=9; bool dentro=false;
  float mu=dot(dir,uSol); vec3 L=vec3(0.); float R=0.; float A=1.; float tm=0.,pm=0.;
  float p0=mix(hg(mu,.8),hg(mu,-.2),.6), p1=mix(hg(mu,.45),hg(mu,-.15),.6);
  for(int i=0;i<230;i++){ if(t>t1||A<.01) break; vec3 p=dir*t;
    if(!dentro){ if(densidad(p,false)>0.){ dentro=true; t-=G*(1.-.25*j); vac=0; if(t<t0) t=t0; continue; } t+=G; continue; }
    float d=densidad(p,true);
    if(d>.001){ vac=0; float od=0.,st=.045; vec3 q=p;
      for(int k=0;k<6;k++){ q+=uSol*st; od+=densidad(q,k<2)*st; st*=1.75; }
      od*=uOpt.x; float h=clamp((alt(p)-uCapa.x)/(uCapa.y-uCapa.x),0.,1.);
      float e=exp(-od)*p0+exp(-od*.28)*p1*.55+exp(-od*.07)*.0796*.38;
      float polvo=1.-exp(-(d*uOpt.x*.22+od*.6));
      float oc=mix(.35,1.,exp(-densidad(p+vec3(0.,.16,0.),false)*uOpt.x*.10));
      vec3 S=uLuz*e*mix(1.,polvo,.55)*12.566+mix(uAmbB,uAmbA,smoothstep(0.,.55,h))*oc;
      float a=exp(-d*uOpt.x*fn); float w=A*(1.-a); L+=S*w; tm+=t*w; pm+=w; A*=a;
      vec3 dr=(p-uRayoP)*vec3(1.,.7,1.); R+=w*exp(-dot(dr,dr)*.32)*(.45+.55*exp(-d*3.)); }
    else { vac++; if(vac>5){ dentro=false; t+=G*.5; continue; } }
    t+=fn; }
  float dist=pm>0.?tm/pm:60.; float br=1.-exp(-pow(dist/uOpt.w,1.4)); L=mix(L,uBruma*(1.-A),br);
  float f=smoothstep(.004,.03,dir.y); o=vec4(L*f,(1.-A)*f); oRayo=vec4(R*f,0.,0.,1.);
}`;

  const FS_ESCENA = CAB + `
out vec4 o;
uniform sampler2D uNub,uNubR,uCiudad,uRayoT; uniform sampler3D uBase;
uniform vec2 uVista; uniform vec4 uCam; /* horizonte (px desde arriba), focal, px por unidad, centro x px */
uniform float uDpr,uEstrellas,uLluvia,uRayo,uBolt,uNiebla,uAncla; uniform vec2 uBanda; /* ciudad: y px, alto px */
uniform vec3 uG[6]; uniform float uGe[6]; uniform vec2 uSolPx; uniform vec3 uHalo,uHalo2; uniform vec4 uDisco; uniform vec3 uLuna; /* es luna, fase, brillo */
uniform vec4 uTexto; uniform vec2 uTope; /* luminancia limite detras del texto; 1 = maxima, 0 = minima */ uniform float uCumbre,uEstira,uAire; /* hasta donde se deja brillar el sol alrededor del disco */ uniform vec3 uMonte[4]; uniform vec3 uBruma,uRoce; uniform vec2 uCorre;
vec3 estrellas(vec2 p){ vec3 c=vec3(0.); for(int k=0;k<3;k++){ float g=k==0?26.:k==1?47.:118.; vec2 q=p+float(k)*13.7,id=floor(q/g),f=fract(q/g); float m=azar(id+77.+float(k)*9.);
    if(m>.52){ vec2 r=vec2(azar(id+3.+float(k)*17.),azar(id+31.+float(k)*5.)); vec2 d=(f-.15-.7*r)*g; float b=pow((m-.52)/.48,3.)*(k==0?.34:k==1?.62:1.1); float s=k==2?mix(.62,1.05,b):.62; float te=azar(id+51.);
      vec3 t=te<.3?vec3(1.,.86,.72):te<.7?vec3(1.):vec3(.78,.87,1.); c+=t*b*exp(-dot(d,d)/(s*s)); if(k==2&&b>.45) c+=t*b*.07*exp(-dot(d,d)/14.); } } return c; }
/* las Tres Marias y su cazador: en diciembre pasan altas sobre Cuenca */
vec3 orion(vec2 p){ vec3 c=vec3(0.); vec3 e[8]; e[0]=vec3(0.,0.,.8); e[1]=vec3(9.5,-4.6,.85); e[2]=vec3(19.,-9.,.75); e[3]=vec3(-10.,-41.,1.05); e[4]=vec3(29.,-46.,.72); e[5]=vec3(-4.,40.,.62); e[6]=vec3(37.,30.,1.2); e[7]=vec3(10.,16.,.32);
  for(int i=0;i<8;i++){ vec2 d=p-e[i].xy; float r=dot(d,d); vec3 t=i==3?vec3(1.,.74,.56):vec3(.82,.9,1.); c+=t*e[i].z*(1.25*exp(-r/.95)+.085*exp(-r/13.)); } return c; }
float suave(float x,float y){ return texture(uBase,vec3(x,y,.27)).a; }
float filoso(float x,float y){ return 1.-abs(suave(x,y)*2.-1.); }
float cresta(int i,float x){
  if(i==0) return .066+.040*suave(x*.17+.62,.11)+.026*filoso(x*.61+.1,.33)+.017*filoso(x*1.9,.71)+.0065*filoso(x*6.1,.2)+.0028*suave(x*17.,.4)+.070*exp(-pow((x-.235)/.115,2.))+.036*exp(-pow((x-.40)/.09,2.))+.048*exp(-pow((x+.215)/.075,2.));
  if(i==1) return .040+.040*suave(x*.21+.3,.52)+.026*filoso(x*.83+.1,.13)+.012*filoso(x*2.7,.4)+.0045*filoso(x*8.,.9)+.034*exp(-pow((x-.56)/.16,2.))+.030*exp(-pow((x+.09)/.10,2.));
  if(i==2) return .016+.036*suave(x*.27+.8,.83)+.020*filoso(x*1.1,.63)+.008*filoso(x*3.7,.05)+.003*filoso(x*11.,.5);
  return -.004+.026*suave(x*.33+.15,.24)+.013*filoso(x*1.6,.74)+.005*filoso(x*5.,.35); }
void main(){
  vec2 p=vec2(uv.x,1.-uv.y)*uVista; vec2 s=vec2(p.x-uCam.w,uCam.x-p.y)/uCam.z; float e=clamp(s.y/uCumbre,0.,1.);
  vec3 c=uG[0]; for(int i=0;i<5;i++) c=mix(c,uG[i+1],smoothstep(uGe[i],uGe[i+1],e));
  vec2 dp=p-uSolPx, ds=dp/uCam.z; float r=length(ds);
  if(uEstrellas>0.){ vec2 tx=max(abs(p-uTexto.xy)-uTexto.zw,0.); float q=uEstrellas*smoothstep(.06,.34,s.y)*(1.-.85*exp(-r*r*30.)*uLuna.x)*mix(.12,1.,smoothstep(0.,46.,length(tx))); c+=(estrellas(p)+orion(p-vec2(uCam.w+uVista.x*-.115,uCam.x-uCam.z*.70)))*q; }
  r*=mix(1.,uEstira,uLuna.x); c+=uHalo*exp(-r*r*5.)+uHalo2*(exp(-r*7.)+uLuna.x*(.9*exp(-r*24.)+.10*exp(-pow((r-.085)/.022,2.))));
  float R=uDisco.x, a=clamp(R-length(dp)+.5,0.,1.);
  if(a>0.){ if(uLuna.x>.5){ vec2 q=dp/R; q.y=-q.y; float z=sqrt(max(1.-dot(q,q),0.)); vec3 n=vec3(q,z); float an=(uLuna.y-.5)*6.2832; vec3 l=vec3(sin(an)*.94,-sin(an)*.34,cos(an));
      float d=smoothstep(-.06,.22,dot(n,l)); vec3 u=n*.21+vec3(.31,.72,.12); float mar=smoothstep(.42,.66,texture(uBase,u).a*.7+texture(uBase,u*2.7).a*.3); float cr=texture(uBase,u*4.3).g;
      vec3 m=uDisco.yzw*(1.-.34*mar)*(.86+.2*cr)*(.72+.28*z); c=mix(c,m*max(uLuna.z,.6),a*max(d,.03)*clamp(uLuna.z*1.5,0.,1.)); }
    else c=mix(c,uDisco.yzw,a); }
  vec2 un=uv+uCorre; vec4 n=bic(uNub,un); float ry=texture(uNubR,un).r; c=c*(1.-n.a)+n.rgb;
  if(uBolt>0.) c+=vec3(.86,.92,1.)*texture(uRayoT,vec2(uv.x,uv.y)).a*uBolt*1.6;
  c+=vec3(.72,.82,1.)*ry*uRayo;
  /* cortinas de lluvia que caen de las nubes lejanas */
  if(uLluvia>0.){ float cu=suave(s.x*.9+.13,.4)*.65+suave(s.x*3.1-s.y*.5,.8)*.35; float hi=azar(vec2(floor((p.x+p.y*.16)*.9),3.)); float v=smoothstep(.4,.72,cu)*smoothstep(.62,.16,s.y)*smoothstep(-.02,.06,s.y); c=mix(c,uBruma*(.74+.2*hi),v*.62*uLluvia); }
  /* El Cajas, cuatro crestas con aire entre medio */
  float x=(p.x-uAncla)/uCam.z; vec2 lz=normalize(uSolPx-p);
  for(int i=0;i<4;i++){ float h=cresta(i,x); float y=h-s.y; float al=clamp(y*uCam.z*uDpr+.5,0.,1.); if(al<=0.) continue;
    float h1=cresta(i,x+.006); vec2 nn=normalize(vec2(h-h1,.006)); float fr=float(i)/3.;
    float ladera=dot(nn,vec2(lz.x,-lz.y)); vec2 e2=vec2(x*2.6+y*3.4*sign(lz.x),y*1.7+fr*.3); float t1=suave(e2.x,e2.y),t2=suave(e2.x+.012,e2.y),t3=suave(e2.x*3.1,e2.y*2.7),t4=suave(e2.x*3.1+.012,e2.y*2.7);
    float esp=clamp(((t1-t2)*9.+(t3-t4)*4.)*sign(lz.x),-1.,1.);
    vec3 m=uMonte[i]*(1.+.26*esp+.14*ladera); m=mix(m,uBruma,(1.-fr*.70)*smoothstep(.0,.15,y)*.66);
    m+=uRoce*(1.-fr*.35)*max(ladera,0.)*exp(-y*uCam.z/7.)*.55; c=mix(c,m,al); }
  /* neblina que se cuela por el valle */
  float ne=suave(x*.8+.2,.5)*.6+suave(x*2.6,.15)*.4; c=mix(c,uBruma,smoothstep(.058,-.012,s.y)*smoothstep(-.10,-.012,s.y)*(.28+.5*ne));
  vec2 uc=vec2(uv.x,(p.y-uBanda.x)/uBanda.y); if(uc.y>0.){ vec4 k=texture(uCiudad,vec2(uc.x,1.-uc.y)); c=mix(c,k.rgb/max(k.a,.001),k.a); }
  if(uLluvia>0.){ vec2 q=vec2((p.x+p.y*.17)*.55,p.y*.021); float g=azar(floor(vec2(q.x,q.y+azar(vec2(floor(q.x),1.))*9.))); float l=smoothstep(.93,1.,g)*smoothstep(0.,.5,fract(q.y+azar(vec2(floor(q.x),1.))*9.)); c+=vec3(.75,.84,.95)*l*.035*uLluvia; }
  if(uNiebla>0.){ float nb=suave(s.x*.4,s.y*.5+.1)*.6+suave(s.x*1.3,s.y*1.6)*.4; c=mix(c,uBruma,uNiebla*clamp(.9-.65*smoothstep(-.05,.75,s.y)+.35*(nb-.5),0.,.96)); }
  c=mix(c,1.-exp(-(c-.72)/.28)*.28,step(.72,c));
  /* detras del texto la luz se frena (o se sube, con tinta oscura) lo justo para que siempre se lea */
  vec2 tv=max(abs(p-uTexto.xy)-uTexto.zw,0.); float tm=1.-smoothstep(0.,uVista.x<700.?110.:270.,length(tv)), tl=clamp(lum(c),1e-4,1.); tm*=1.-max(a,uAire>0.?.92*exp(-dot(dp,dp)/(uAire*uAire)):0.); /* el sol y la luna no se apagan: solo se dibujan lejos de las letras */
  if(uTope.y>.5) c*=mix(1.,min(tl,uTope.x*pow(tl,.35))/tl,tm); /* comprime sin aplanar: las nubes conservan su forma */
  else c*=mix(1.,max(tl,uTope.x)/max(tl,1e-3),tm);
  c=lineal(clamp(srgb(c)+(azar(gl_FragCoord.xy+.7)-.5)/255.,0.,1.)); o=vec4(c,1.); }`;

  const FS_COPIA = CAB + `out vec4 o; uniform sampler2D uT; uniform float uCod; void main(){ vec4 c=texture(uT,uv); o=uCod>.5?vec4(srgb(c.rgb),1.):c; }`;
  const FS_PREMUL = CAB + `out vec4 o; uniform sampler2D uT; uniform vec4 uM; void main(){ vec2 u=(uv-uM.xy)/uM.zw; vec4 c=texture(uT,vec2(u.x,1.-u.y)); float d=step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.); o=vec4(c.rgb*c.a,c.a)*d; }`;
  const FS_GAUSS = CAB + `out vec4 o; uniform sampler2D uT; uniform vec2 uPaso; uniform float uS; void main(){ vec4 s=vec4(0.); float n=0.; for(int i=-8;i<=8;i++){ float x=float(i); float w=exp(-x*x/(2.*uS*uS)); s+=texture(uT,uv+uPaso*x)*w; n+=w; } o=s/n; }`;

  /* ---- el vidrio ---- */
  const FS_VIDRIO = CAB + `
out vec4 o; uniform sampler2D uEsc,uB1,uB2,uObj,uObjB; uniform vec2 uTam,uVista,uPos,uLuzPx; uniform float uEscala;
uniform vec4 uForma; /* radio, canto, grosor, fondo */ uniform vec3 uLampo,uTinte,uVelo,uCantoC; uniform vec4 uTono; /* tinte, velo, tope, claro */
uniform vec4 uObjR; uniform vec2 uObjF; uniform float uObjL; uniform float uAlza,uMojado,uEmpa,uRelam;
float caja(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; vec2 m=max(q,0.); return min(max(q.x,q.y),0.)+pow(pow(m.x,2.35)+pow(m.y,2.35)+1e-6,1./2.35)-r; }
vec2 hacia(vec2 q){ return clamp((uPos+q)/uVista,.0015,.9985); }
vec3 fondo(vec2 q,float f){ vec2 u=hacia(q); u.y=1.-u.y; vec3 c;
  if(f<.5) c=mix(texture(uEsc,u).rgb,bic(uB1,u).rgb,f*2.); else c=mix(bic(uB1,u).rgb,bic(uB2,u).rgb,f*2.-1.);
  if(uObjR.z>0.){ vec2 v=(q-uObjR.xy)/uObjR.zw; if(v.x>0.&&v.y>0.&&v.x<1.&&v.y<1.){ v.y=1.-v.y; float ap=1.-smoothstep(uObjF.x,uObjF.y,1.-v.y); vec4 k=mix(texture(uObj,v),texture(uObjB,v),f)*ap; k.rgb*=uObjL; c=c*(1.-k.a)+k.rgb; } }
  return c; }
vec2 desvio(vec3 n,float eta,float z){ vec3 r=refract(vec3(0.,0.,-1.),n,eta); return r.xy/max(-r.z,.18)*z; }
/* gotas de lluvia: solo sobre la pieza que se cayo */
vec3 gotas(vec2 p){ vec3 g=vec3(0.); for(int k=0;k<3;k++){ float L=k==0?46.:k==1?25.:13.; vec2 q=p+float(k)*vec2(17.3,9.1); vec2 id=floor(q/L); vec2 f=q-id*L; float a=azar(id+float(k)*31.); if(a<(k==0?.60:k==1?.52:.46)) continue;
    vec2 ce=(vec2(azar(id+7.),azar(id+13.))*.46+.27)*L; float R=L*mix(.13,.25,azar(id+23.)); vec2 d=f-ce; d.x*=1.+.12*sign(d.y); d.y*=d.y<0.?.72:1.; float l=length(d)/R; if(l<1.){ g.xy=d/R; g.z=sqrt(1.-l*l); } } return g; }
vec3 aLab(vec3 c){ vec3 m=vec3(dot(c,vec3(.4122214708,.5363325363,.0514459929)),dot(c,vec3(.2119034982,.6806995451,.1073969566)),dot(c,vec3(.0883024619,.2817188376,.6299787005))); m=pow(max(m,0.),vec3(1./3.)); return vec3(dot(m,vec3(.2104542553,.793617785,-.0040720468)),dot(m,vec3(1.9779984951,-2.428592205,.4505937099)),dot(m,vec3(.0259040371,.7827717662,-.808675766))); }
vec3 deLab(vec3 c){ vec3 m=vec3(c.x+.3963377774*c.y+.2158037573*c.z,c.x-.1055613458*c.y-.0638541728*c.z,c.x-.0894841775*c.y-1.291485548*c.z); m=m*m*m; return max(vec3(dot(m,vec3(4.0767416621,-3.3077115913,.2309699292)),dot(m,vec3(-1.2684380046,2.6097574011,-.3413193965)),dot(m,vec3(-.0041960863,-.7034186147,1.707614701))),0.); }
float smax(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return max(a,b)+h*h*k*.25; }
void main(){
  vec2 p=vec2(uv.x,1.-uv.y)*uTam, c=p-uTam*.5, b=uTam*.5; float d=-caja(c,b,uForma.x); float aa=clamp(d*uEscala+.5,0.,1.); if(aa<=0.){ o=vec4(0.); return; }
  vec2 g=vec2(caja(c-vec2(.6,0.),b,uForma.x)-caja(c+vec2(.6,0.),b,uForma.x),caja(c-vec2(0.,.6),b,uForma.x)-caja(c+vec2(0.,.6),b,uForma.x)); g/=max(length(g),1e-4); /* hacia adentro */
  float C=uForma.y*(1.+.16*uAlza), t=clamp(d/C,0.,1.), k=1.-t; float E=2.5; float q=max(1.-pow(k,E),1e-4); float hh=pow(q,1./E); float dh=min(pow(k,E-1.)*pow(q,1./E-1.),5.);
  float G=uForma.z*(1.+.22*uAlza); vec3 n=normalize(vec3(-g*dh*G/C,1.)); float esm=smoothstep(.55,1.22,d/C);
  vec3 go=uMojado>0.?gotas(p):vec3(0.); float gm=go.z*uMojado; if(gm>0.){ n=normalize(vec3(n.xy*(1.-gm)+go.xy*1.5*uMojado,max(go.z,.25))); }
  float z=hh*G+uForma.w; float f=esm*(1.-.85*smoothstep(0.,.35,gm)); vec3 col;
  if(d<C*1.3||gm>0.){ float zz=mix(z,9.,smoothstep(0.,.1,gm)*step(C*1.05,d)); vec2 r1=desvio(n,1./1.475,zz), r2=desvio(n,1./1.5,zz), r3=desvio(n,1./1.53,zz); vec3 a1=fondo(p+r1,f),a2=fondo(p+r2,f),a3=fondo(p+r3,f); col=vec3(a1.r,a2.g,a3.b); }
  else col=fondo(p,f);
  if(uEmpa>0.) col=mix(col,vec3(lum(col))*1.04+.02,uEmpa*.6*esm);
  /* el canto pule la luz: refleja lo de afuera y se tiñe por ser mas largo el camino */
  float F=.03+.97*pow(1.-n.z,4.2); vec2 fu=hacia(p+n.xy*150.); vec3 am=bic(uB2,vec2(fu.x,1.-fu.y)).rgb; col*=mix(vec3(1.),uCantoC,.42*(1.-esm)); col=mix(col,am*1.12,F*.62*(1.-esm));
  /* cara esmerilada: tiñe, vela y se regula para que el texto siempre se lea */
  vec3 ca=col*mix(vec3(1.),uTinte,uTono.x); vec3 lb=mix(aLab(ca),aLab(uVelo),uTono.y*(1.+.5*uEmpa));
  if(uTono.w>.5){ float l0=lb.x, l1=smax(l0,uTono.z,.13); lb.x=l1; lb.yz*=mix(1.,.86,clamp((l1-l0)*2.2,0.,1.)); } else { float l0=lb.x, l1=-smax(-l0,-uTono.z,.14); lb.x=l1; lb.yz*=mix(1.,clamp(l1/max(l0,.01),0.,1.),.55); }
  ca=deLab(lb);
  float cu=smoothstep(.25,1.12,d/C); col=mix(col,ca,cu);
  /* luz del sol o de la luna */
  vec2 l=uLuzPx-(uPos+p); l/=max(length(l),1.); float nl=dot(-g,l), a=max(nl,0.), m=max(-nl,0.);
  vec3 L3=normalize(vec3(l*.86,.5)), H=normalize(L3+vec3(0.,0.,1.)); float es=pow(max(dot(n,H),0.),150.)*step(.001,k), es2=pow(max(dot(vec3(-n.xy,n.z),H),0.),70.)*step(.001,k);
  float oscuro=uTono.w>.5?.30:.42; col*=1.-oscuro*pow(k,1.5)*(.25+.75*m);
  col+=uLampo*(pow(k,2.6)*pow(a,1.5)*.22+es*.75*a+es2*.26*m);
  /* se apaga antes de llegar al radio: mas adentro la direccion del borde cambia de golpe y se veria un pliegue */
  col+=uLampo*exp(-pow((d-C*1.45)/(C*.85),2.))*pow(m,1.4)*(uTono.w>.5?.13:.05)*(1.-smoothstep(uForma.x*.55,uForma.x,d));
  float filo=exp(-pow((d-1.05)/.95,2.)); col+=uLampo*filo*(.13+.92*pow(a,1.5)+.36*pow(m,2.2));
  float borde=exp(-pow((d-C*1.02)/.8,2.)); col+=uLampo*borde*(.030+.07*m);
  if(gm>0.){ float br=pow(max(dot(normalize(vec3(go.xy,go.z)),normalize(vec3(-.45,-.6,.62))),0.),22.); col=mix(col,col*.62,smoothstep(.55,0.,go.z)*uMojado*.8*step(.001,go.z)); col+=vec3(.9,.96,1.)*br*.75*uMojado; }
  col+=uRelam*vec3(.7,.8,1.)*(.05+.35*filo);
  vec3 s=srgb(col)+(azar(gl_FragCoord.xy)-.5)*(.012+.014*esm); o=vec4(s*aa,aa); }`;

  /* ============ 3. WEBGL ============ */
  function programa(fs) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error("sombreador: " + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("enlace: " + gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace(/\[0\]$/, "")] = [gl.getUniformLocation(p, a.name), a.type]; }
    return { p, u };
  }
  function usar(P, v) {
    gl.useProgram(P.p); let un = 0;
    for (const k in v) { const w = P.u[k]; if (!w) continue; const [l, t] = w, x = v[k];
      if (t === gl.SAMPLER_2D || t === gl.SAMPLER_3D) { gl.activeTexture(gl.TEXTURE0 + un); gl.bindTexture(t === gl.SAMPLER_3D ? gl.TEXTURE_3D : gl.TEXTURE_2D, x); gl.uniform1i(l, un++); }
      else if (t === gl.FLOAT) typeof x === "number" ? gl.uniform1f(l, x) : gl.uniform1fv(l, x);
      else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, x); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(l, x); else if (t === gl.FLOAT_VEC4) gl.uniform4fv(l, x); else if (t === gl.INT) gl.uniform1i(l, x); }
  }
  const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  function textura(w, h, f, viejo) {
    if (viejo && viejo.w === w && viejo.h === h) return viejo; if (viejo) { gl.deleteTexture(viejo.t); gl.deleteFramebuffer(viejo.f); }
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); ajustes(gl.TEXTURE_2D, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f: fb, w, h };
  }
  function ajustes(d, m) { gl.texParameteri(d, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(d, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(d, gl.TEXTURE_WRAP_S, m); gl.texParameteri(d, gl.TEXTURE_WRAP_T, m); if (d === gl.TEXTURE_3D) gl.texParameteri(d, gl.TEXTURE_WRAP_R, m); }
  const hacia = x => { gl.bindFramebuffer(gl.FRAMEBUFFER, x ? x.f : null); if (x) gl.viewport(0, 0, x.w, x.h); };
  function subir(fuente, formato, viejo) { const t = viejo || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, formato, gl.RGBA, gl.UNSIGNED_BYTE, fuente); ajustes(gl.TEXTURE_2D, gl.CLAMP_TO_EDGE); return t; }

  function volumen(N, modo) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, N, N, N); ajustes(gl.TEXTURE_3D, gl.REPEAT);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, N, N);
    for (let i = 0; i < N; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, i); usar(P.ruido, { modo, z: (i + .5) / N }); tri(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); return t;
  }

  function encender() {
    taller = document.createElement("canvas"); gl = taller.getContext("webgl2", { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: "low-power", failIfMajorPerformanceCaveat: !FORZAR });
    if (!gl) return false;
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return false;
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    P = { ruido: programa(FS_RUIDO), nubes: programa(FS_NUBES), escena: programa(FS_ESCENA), copia: programa(FS_COPIA), premul: programa(FS_PREMUL), gauss: programa(FS_GAUSS), vidrio: programa(FS_VIDRIO) };
    vol.base = volumen(96, 0); vol.det = volumen(32, 1);
    /* El celular puede apagar WebGL con la pagina en segundo plano: se pasa al respaldo y se vuelve a intentar. */
    taller.addEventListener("webglcontextlost", e => { e.preventDefault(); respaldo(); if (++perdidas > 4) raiz.dataset.foto = "si"; else setTimeout(() => { T = {}; objetos.clear(); probado = false; if (actual) poner(actual); }, 1200); });
    return true;
  }

  /* ============ 4. LA ESCENA ============ */
  const mul = (a, k) => a.map(v => v * k), col = v => v.c, fz = v => mul(v[0].c, v[1]);
  const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
  const L = h => Momentos.lin(h);
  /* composicion por tamaño de pantalla: donde cae el horizonte, por donde sale y se pone el sol, las cupulas y las torres de nube */
  function encuadre(W, H) {
    const pc = W >= 1200;
    return pc ? { horizonte: H - 118, U: 900, ancla: Math.max(214, W * .152), k: .74, solX: [.90, .118], lunaX: Math.max(330, W * .235), lunaY: H - 372, claro: [-.62, .60, .40, .36], texto: [W * .148, 316, 180, 100],
        torres: [[.10, 13, 2.5, .74], [.30, 11, 2.7, .98], [.52, 12.5, 2.6, .86], [.73, 11, 2.2, .66], [-.43, 24, 2.7, .52], [-.72, 30, 3.2, .42], [-.17, 21, 2.0, .5]] }
      : { horizonte: H - 50, U: 660, ancla: W * .40, k: .45, solX: [.84, .885], lunaX: W * .885, lunaY: 114, claro: [-.12, 1.02, .30, .16], texto: [W * .42, 84, W * .38, 50],
        torres: [[.13, 13, 2.2, .74], [-.17, 16, 2.4, .6], [.27, 19, 2.6, .58], [-.02, 24, 2.7, .5], [.26, 7.2, .8, .56], [0, 0, 1, 0], [0, 0, 1, 0]] };
  }

  /* Donde esta el texto que va directo sobre el cielo: centro y mitad de cada lado. */
  function cajaTexto() {
    const r = [...document.querySelectorAll(".mirador > *")].map(x => x.getBoundingClientRect()).filter(x => x.width && x.bottom > 0); if (!r.length) return null;
    const x0 = Math.min(...r.map(x => x.left)), x1 = Math.max(...r.map(x => x.right)), y0 = Math.min(...r.map(x => x.top)), y1 = Math.max(...r.map(x => x.bottom));
    return y1 > y0 ? [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2] : null;
  }
  /* Cuanto hay del centro del disco a la letra o el boton mas cercano de la cabecera. */
  function lejosDeLetras(x, y) {
    /* En el celular la cabecera se va con la pagina y el cielo no: se mide como si la pagina estuviera arriba. */
    if (getComputedStyle(document.querySelector(".mirador")).position !== "sticky") y -= scrollY;
    return Math.min(1e4, ...[...document.querySelectorAll(".mirador h1, .cielo-estado, .cielo-detalle, .revisiones li, .remedios .boton, .mirador [data-buscar]")].map(el => {
      const g = document.createRange(); g.selectNodeContents(el); const c = el.matches("button, a") ? el.getBoundingClientRect() : g.getBoundingClientRect();
      return c.width ? Math.hypot(Math.max(c.left - x, 0, x - c.right), Math.max(c.top - y, 0, y - c.bottom)) : 1e4;
    }));
  }
  function componer(hora, clima, fecha) {
    const m = Momentos.en(hora), k = CLIMAS[clima] || CLIMAS.bien, E = encuadre(vista.w, vista.h); const frac = (hora - SALE) / (SEPONE - SALE);
    const deDia = hora > SALE - .55 && hora < SEPONE + .35; const cs = Math.cos(Math.PI * Math.min(1.03, Math.max(-.05, frac))); const alt = Math.sin(Math.PI * frac) * ALTO_MAX;
    let sx, sy, luna = [0, 0, 1];
    if (deDia) {
      const tarde = donde => vista.w * (.5 + (.5 - donde) * cs);
      sx = cs > 0 ? vista.w * (.5 + (E.solX[0] - .5) * cs) : tarde(E.solX[1]); sy = E.horizonte - E.U * 1.6 * Math.tan(rad(Math.max(-4, Math.min(alt, 80))));
      /* En PC, mientras esta a la altura del texto, baja por el hueco entre la columna y las piezas. Mas abajo se corre
         hacia las cupulas, donde los cerros son bajos y se lo ve ponerse. */
      const texto = cajaTexto(), piezas = document.querySelector("#tablero");
      if (cs < 0 && vista.w >= 1200 && texto && piezas) {
        const borde = piezas.getBoundingClientRect().left, q = Math.min(1, Math.max(0, (sy - texto[1] - texto[3] - m.radio) / 130)), s = q * q * (3 - 2 * q);
        sx = tarde(Math.min((texto[0] + texto[2] + borde) / 2, borde - m.radio - 4) / vista.w) * (1 - s) + sx * s;
      }
    }
    else { sx = E.lunaX; sy = E.lunaY; luna = [1, faseLunar(fecha), 1]; }
    /* direccion de la luz sobre las nubes: algo mas lateral que la real, para que tengan volumen */
    const u = (sx - vista.w / 2) / E.U, v = (E.horizonte - sy) / E.U; const alto = Math.min(1, Math.max(0, alt / 45));
    const dir = deDia ? norm([u * 1.25 + .28 * alto, Math.max(.16, Math.min(v, 1.6)), .75 - 1.05 * alto]) : norm([u * 1.2, v, .8]);
    if (k.apaga) apagar(m, k.apaga, deDia, clima);
    /* 4.8 a 1 contra la tinta secundaria, que es la mas debil: algo mas que el 4.5 de la norma */
    const Lt = Momentos.lum(m.cieloTinta2.c), clara = Lt > .4, tope = clara ? [(Lt + .05) / 4.8 - .05, 1] : [4.8 * (Lt + .05) - .05, 0];
    /* El sol se dibuja solo si no queda detras de una letra, y su resplandor llega hasta donde no le quita contraste a ninguna. */
    const radio = m.radio * (vista.w < 700 ? .72 : 1), lejos = deDia ? lejosDeLetras(sx, sy) : 0, disco = !deDia || lejos > radio + 6 ? radio : -9;
    return { tope, disco, aire: deDia && disco > 0 ? Math.min(radio * 3, lejos / 1.9) : 0, texto: cajaTexto() || E.texto, m, k, E, hora, clima, deDia, sol: [sx, sy], luna, dir, alt };
  }
  function apagar(m, f, deDia, clima) {
    const S = (clima === "caido" ? TORMENTA : NUBLADO)[deDia ? "dia" : "noche"], t = clima === "caido" ? 1 : .86; const mz = (a, b) => ({ c: Momentos.mezclaLin(a.c, L(b), t) });
    m.g = m.g.map((c, i) => mz(c, S.g[i])); m.bruma = mz(m.bruma, S.bruma); m.montes = m.montes.map((c, i) => mz(c, S.montes[i])); m.techos = m.techos.map((c, i) => mz(c, S.techos[i])); m.cupula = m.cupula.map((c, i) => mz(c, S.cupula[i])); m.muro = m.muro.map((c, i) => mz(c, S.muro[i]));
    for (const q of ["luz", "ambA", "ambB"]) m[q] = [mz(m[q][0], S[q][0]), m[q][1] + (S[q][1] - m[q][1]) * t]; m.halo = [m.halo[0], m.halo[1] * (1 - t)]; m.halo2 = [m.halo2[0], m.halo2[1] * (1 - t)]; m.estrellas *= 1 - t; m.ventana = mz(m.ventana, S.ventana); m.roce = [m.roce[0], m.roce[1] * (1 - t * .8)]; m.encendidas = Math.max(m.encendidas, S.encendidas * t);
    if (clima === "caido") { const V = TORMENTA.vidrio; for (const q in V) m[q] = Array.isArray(V[q]) && typeof V[q][0] === "string" ? [{ c: L(V[q][0]) }, V[q][1]] : typeof V[q] === "string" && V[q][0] === "#" ? { c: L(V[q]) } : V[q]; }
    if (clima === "caido" || clima === "aviso") { m.cieloTinta = { c: L("#f6fafd") }; m.cieloTinta2 = { c: L("#dde6ee") }; }
  }

  function camara(E, W, H) { return { nubes: [(H - E.horizonte) / E.U, 1.6, W / E.U, 0], alto: H / E.U, px: [E.horizonte, 1.6, E.U, W / 2] }; }

  /* nubes: n muestras que se acumulan; en uso normal se reparten en varios cuadros */
  function* pintarNubes(S, muestras, franjas) {
    const { m, k, E } = S, W = vista.w, H = vista.h, K = camara(E, W, H); const e = Math.min(1, 760 / Math.max(W, H * .9)) * (W < 700 ? 1.25 : 1); const w = Math.round(W * e), h = Math.round(H * e);
    if (!T.nub || T.nub.w !== w || T.nub.h !== h) { T.nub = textura(w, h, gl.RGBA16F, T.nub); T.nubR = textura(w, h, gl.RGBA16F, T.nubR); gl.bindFramebuffer(gl.FRAMEBUFFER, T.nub.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, T.nubR.t, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); }
    const cr = k.crece || 1, cp = k.capa || [1.5, 5.2, 4]; const torres = E.torres.map(([a, d, r, al]) => [a / 1.6 * d, d, r * cr, Math.min(1, al * (1 + (cr - 1) * .6))]);
    const v = { uBase: vol.base, uDet: vol.det, uCam: K.nubes, uAlto: K.alto, uSol: S.dir, uLuz: fz(m.luz), uAmbA: fz(m.ambA), uAmbB: fz(m.ambB), uBruma: col(m.bruma),
      uCapa: [cp[0], cp[1], k.cobertura, cp[2]], uOpt: [k.sigma, .5, .16, 38], uViento: [semilla * 7.31, 0, semilla * 3.77], uClaro: E.claro, uAbre: k.claro ?? .96, uTorre: torres.flat(), uRayoP: [(E.ancla + 190 * (W > 700 ? 1 : .6) - W / 2) / E.U / 1.6 * 13, 2.5, 13] };
    for (let i = 0; i < muestras; i++) for (let f = 0; f < franjas; f++) {
      hacia(T.nub); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.floor(h * f / franjas), w, Math.ceil(h / franjas) + 1); gl.enable(gl.BLEND); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); gl.blendColor(0, 0, 0, 1 / (i + 1));
      usar(P.nubes, { ...v, uJit: i }); tri(); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); yield f === franjas - 1;
    }
  }

  function pintarCiudad(S) {
    const { m, E } = S, W = vista.w, H = vista.h, alto = Math.round((H - E.horizonte) + 250 * E.k), css = Momentos.css; const cv = document.createElement("canvas");
    Ciudad.dibujar(cv, { W, H: alto, dpr, x0: E.ancla, k: E.k, suelo: alto - (H - E.horizonte) + 34 * E.k, lado: S.sol[0] < E.ancla + 40 ? -1 : 1, noche: S.deDia && S.clima !== "caido" ? 0 : 1,
      colores: { cupula: m.cupula.map(c => css(c.c)), muro: m.muro.map(c => css(c.c)), techos: m.techos.map(c => css(c.c)), ventana: css(m.ventana.c), encendidas: m.encendidas } });
    /* sube ya multiplicado por su transparencia */
    const t = subir(cv, gl.SRGB8_ALPHA8); T.ciudad = textura(cv.width, cv.height, gl.RGBA16F, T.ciudad); hacia(T.ciudad); usar(P.premul, { uT: t, uM: [0, 0, 1, 1] }); tri(); gl.deleteTexture(t); S.banda = [H - alto, alto];
    if (S.k.lluvia && !T.rayo) { const r = document.createElement("canvas"); Ciudad.rayo(r, Math.round(W / 1), Math.round(H / 1), E.ancla + 128 * (W > 700 ? 1 : .8), H * (W > 700 ? .52 : .7), E.horizonte - 26); T.rayo = subir(r, gl.RGBA); }
    if (!T.nada) { const r = document.createElement("canvas"); r.width = r.height = 2; T.nada = subir(r, gl.RGBA); }
  }

  function pintarEscena(S, corre = 0, rayo = S.k.rayo, bolt = 0) {
    const { m, k, E } = S, W = vista.w, H = vista.h; T.esc = textura(Math.round(W * dpr), Math.round(H * dpr), gl.SRGB8_ALPHA8, T.esc); hacia(T.esc);
    const lunaB = S.luna[0] ? m.disco[1] : 1;
    usar(P.escena, { uNub: T.nub.t, uNubR: T.nubR.t, uCiudad: T.ciudad.t, uRayoT: T.rayo && bolt ? T.rayo : T.nada, uBase: vol.base, uVista: [W, H], uCam: camara(E, W, H).px, uDpr: dpr, uEstrellas: m.estrellas, uLluvia: k.lluvia, uRayo: bolt ? Math.max(rayo, 1.15) : rayo, uBolt: bolt, uNiebla: k.niebla || 0, uAncla: E.ancla, uBanda: S.banda, uG: m.g.flatMap(col), uGe: m.e, uSolPx: S.sol, uHalo: fz(m.halo), uHalo2: fz(m.halo2),
      uDisco: [k.disco && !(S.deDia && !m.disco[1]) ? S.disco : -9, ...mul(m.disco[0].c, S.deDia ? m.disco[1] : 1)], uLuna: [S.luna[0], S.luna[1], lunaB], uTexto: S.texto, uTope: S.tope, uAire: k.disco && m.disco[1] ? S.aire : 0, uEstira: W < 700 ? 1.5 : 1, uCumbre: Math.max(.83, E.horizonte / E.U * .97), uMonte: m.montes.flatMap(col), uBruma: col(m.bruma), uRoce: fz(m.roce), uCorre: [corre, 0] }); tri();
    /* tres nitideces: la que se dobla en el canto, la intermedia y la de la cara */
    const cad = [[T.esc, "m1", 2, .9], ["m1", "b1", 4, 1.35], ["b1", "b2", 8, 1.5]];
    for (const [de, a, div, s] of cad) { const o = typeof de === "string" ? T[de] : de, w = Math.max(8, Math.round(W / div)), h = Math.max(8, Math.round(H / div)); T[a + "x"] = textura(w, h, gl.SRGB8_ALPHA8, T[a + "x"]); T[a] = textura(w, h, gl.SRGB8_ALPHA8, T[a]); hacia(T[a + "x"]); usar(P.gauss, { uT: o.t, uPaso: [1 / w, 0], uS: s }); tri(); hacia(T[a]); usar(P.gauss, { uT: T[a + "x"].t, uPaso: [0, 1 / h], uS: s }); tri(); }
  }
  function mostrarEscena() {
    const aw = T.esc.w, ah = T.esc.h; asegurarTaller(aw, ah); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, aw, ah); usar(P.copia, { uT: T.esc.t, uCod: 1 }); tri();
    if (lienzo.width !== aw || lienzo.height !== ah) { lienzo.width = aw; lienzo.height = ah; } ctx.drawImage(taller, 0, taller.height - ah, aw, ah, 0, 0, aw, ah);
  }
  function asegurarTaller(w, h) { if (taller.width < w || taller.height < h) { taller.width = Math.max(taller.width, w); taller.height = Math.max(taller.height, h); } }

  /* ============ 5. LAS PIEZAS ============ */
  /* En el celular el canto es mas angosto, para que no pase por debajo de los titulos. */
  const GROSORES = { bloque: { canto: 25, grosor: 30, fondo: 14 }, angosto: { canto: 13, grosor: 17, fondo: 10 }, placa: { canto: 16, grosor: 17, fondo: 8 }, lamina: { canto: 10, grosor: 10, fondo: 5 } };
  function objeto(el) { /* lo que flota detras de una pieza: disco, agente, mascota */
    if (objetos.has(el)) return objetos.get(el); if (el.hidden || el.tagName === "IMG" && !(el.complete && el.naturalWidth)) return null; const w = el.naturalWidth || el.width, h = el.naturalHeight || el.height; if (!w || !h) return null;
    const M = .16, W = Math.min(720, Math.round(w * (1 + 2 * M))), H = Math.round(W * h / w); const t = subir(el, gl.SRGB8_ALPHA8); const n = textura(W, H, gl.SRGB8_ALPHA8); hacia(n); usar(P.premul, { uT: t, uM: [M / (1 + 2 * M), M / (1 + 2 * M), 1 / (1 + 2 * M), 1 / (1 + 2 * M)] }); tri(); gl.deleteTexture(t);
    const bw = 160, bh = Math.round(160 * h / w); const a = textura(bw, bh, gl.SRGB8_ALPHA8), b = textura(bw, bh, gl.SRGB8_ALPHA8); let s = n; for (let i = 0; i < 2; i++) { hacia(a); usar(P.gauss, { uT: s.t, uPaso: [1 / bw, 0], uS: 2.9 }); tri(); hacia(b); usar(P.gauss, { uT: a.t, uPaso: [0, 1 / bh], uS: 2.9 }); tri(); s = b; }
    const r = { n, b, M }; objetos.set(el, r); return r;
  }
  function pintarVidrio(z) {
    if (!listo || !escena) return; const r = z.el.getBoundingClientRect(); if (!r.width || r.bottom < -30 || r.top > innerHeight + 30) { z.pendiente = true; return; }
    const w = z.el.offsetWidth, h = z.el.offsetHeight, esc = moviendo && nivel === 1 ? 1 : 2, W = Math.round(w * esc), H = Math.round(h * esc); const m = escena.m, g = GROSORES[vista.w < 1200 ? "angosto" : z.tipo], cv = z.lente;
    let oR = [0, 0, 0, 0], ob = null; if (z.objeto) { ob = objeto(z.objeto); if (ob) { const x = z.objeto.offsetLeft, y = z.objeto.offsetTop, a = z.objeto.offsetWidth, b = z.objeto.offsetHeight; oR = [x - a * ob.M, y - b * ob.M, a * (1 + 2 * ob.M), b * (1 + 2 * ob.M)]; } }
    const el = z.el; asegurarTaller(W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND);
    usar(P.vidrio, { uEsc: T.esc.t, uB1: T.b1.t, uB2: T.b2.t, uObj: ob ? ob.n.t : T.nada, uObjB: ob ? ob.b.t : T.nada, uTam: [w, h], uVista: [vista.w, vista.h], uPos: [r.left, r.top], uLuzPx: luzPara(escena), uEscala: esc, uForma: [z.radio, g.canto, g.grosor, g.fondo], uLampo: fz(m.lampo), uTinte: col(m.tinte[0]), uVelo: col(m.velo[0]), uCantoC: col(m.canto), uTono: [m.tinte[1], m.velo[1], m.tope, m.claro ? 1 : 0], uObjR: oR, uObjF: (z.objeto && z.objeto.dataset.funde || ".3,.8").split(",").map(Number), uObjL: Math.pow(m.objeto[0], 2.2), uAlza: z.alza || 0, uMojado: el.dataset.clima === "caido" ? 1 : 0, uEmpa: el.dataset.clima === "aviso" ? 1 : 0, uRelam: z.relam || 0 }); tri();
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } else z.ctx.clearRect(0, 0, W, H); z.ctx.drawImage(taller, 0, taller.height - H, W, H, 0, 0, W, H); z.pendiente = false;
  }
  /* de dia, con el sol casi encima, la luz entra desde arriba; al amanecer y atardecer, de costado */
  function luzPara(S) { const alto = Math.max(0, S.alt); return S.deDia && alto > 20 ? [S.sol[0], Math.min(S.sol[1], -260)] : S.k.disco ? [S.sol[0], Math.min(S.sol[1], vista.h * .55)] : [vista.w * .34, -300]; }
  let pedido = 0; const pintarPiezas = t => { pedido = 0; vigilar(t); for (const z of piezas) pintarVidrio(z); }; const pedir = () => { if (!pedido) pedido = requestAnimationFrame(pintarPiezas); };

  function registrar(el) {
    if ([...piezas].some(z => z.el === el)) return; const lente = document.createElement("canvas"); lente.className = "lente"; lente.setAttribute("aria-hidden", "true"); const sombra = document.createElement("span"); sombra.className = "sombra"; sombra.setAttribute("aria-hidden", "true");
    const ob = el.querySelector(":scope > .objeto"); if (ob) ob.after(sombra, lente); else el.prepend(sombra, lente);
    const z = { el, lente, ctx: lente.getContext("2d"), tipo: el.dataset.vidrio || "placa", objeto: ob, radio: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 28, alza: 0 }; piezas.add(z);
    if (ob && ob.tagName === "IMG" && !ob.complete) ob.addEventListener("load", () => pintarVidrio(z), { once: true });
    new ResizeObserver(() => { z.radio = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 28; pedir(); }).observe(el);
    if (matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches && z.tipo === "bloque") { let meta = 0, corre = 0; const paso = () => { z.alza += (meta - z.alza) * .2; if (Math.abs(meta - z.alza) < .01) { z.alza = meta; corre = 0; } else corre = requestAnimationFrame(paso); pintarVidrio(z); }; const ir = v => { meta = v; if (!corre) corre = requestAnimationFrame(paso); }; el.addEventListener("pointerenter", () => ir(1)); el.addEventListener("pointerleave", () => ir(0)); }
    return z;
  }

  /* ============ 6. ARRANQUE ============ */
  const semilla = 1, cuadro = () => new Promise(requestAnimationFrame); let actual = null, turno = 0;
  function medir() { const r = lienzo.getBoundingClientRect(); vista = { w: Math.round(r.width), h: Math.round(r.height) }; dpr = Math.min(2, devicePixelRatio || 1); }
  /* La hora tambien viste la pagina: tinta, sombras y de que lado brillan los bordes. */
  function vestir(S) {
    const m = S.m, c = v => Momentos.css(v.c), e = raiz.style;
    raiz.dataset.tono = m.claro ? "claro" : "ahumado"; raiz.dataset.momento = m.nombre; raiz.dataset.clima = S.clima; raiz.dataset.letra = Momentos.lum(m.cieloTinta2.c) > .4 ? "clara" : "oscura";
    for (const [k, v] of [["--tinta", c(m.tinta)], ["--tinta-2", c(m.tinta2)], ["--cielo-tinta", c(m.cieloTinta)], ["--cielo-tinta-2", c(m.cieloTinta2)], ["--lampo", c(m.lampo[0])],
      ["--objeto", `brightness(${m.objeto[0]}) saturate(${m.objeto[1]})`], ["--sombra", m.sombra], ["--cenit", c(m.g[5])], ["--medio", c(m.g[2])], ["--horizonte", c(m.g[1])]]) e.setProperty(k, v);
    const l = luzPara(S), dx = l[0] - vista.w * .62, dy = l[1] - vista.h * .45, n = Math.hypot(dx, dy) || 1;
    e.setProperty("--lx", (dx / n).toFixed(3)); e.setProperty("--ly", (dy / n).toFixed(3));
    const t = document.querySelector('meta[name="theme-color"]'); if (t) t.content = c(m.g[5]);
    raiz.dataset.cielo = S.clima === "bien" ? m.nombre : S.clima === "neblina" ? "aviso" : S.clima;
  }
  /* Pinta el cielo de una hora y un clima. Tarda uno o dos segundos repartidos en
     muchos cuadros; mientras tanto se ve el degradado (o el cielo anterior, con su
     misma tinta, para que el texto siempre se lea). */
  async function poner({ hora, clima, fecha = Date.now() }) {
    actual = { hora, clima, fecha }; const mio = ++turno;
    medir(); const S = componer(hora, clima, fecha);
    if (!listo) vestir(S);
    /* Preparar WebGL detiene la pagina un momento: primero se dibuja lo que se puede tocar. */
    if (!probado) { await cuadro(); await cuadro(); encenderUnaVez(); if (mio !== turno) return; }
    if (!gl) { vestir(S); return; }
    /* Se espera a que la tarjeta grafica termine cada franja. Si es muy lenta se deja el cielo ya
       pintado; si es algo lenta, se conforma con menos muestras (salen nubes con un poco mas de grano). */
    const inicio = performance.now(); let franjas = 0, pesadas = 0;
    for (const completa of pintarNubes(S, CELULAR ? 5 : 8, CELULAR ? 10 : 6)) {
      const ms = await terminar(); if (mio !== turno || !gl) return;
      franjas++; pesadas = ms > 240 ? pesadas + 1 : 0;
      if (FORZAR) continue;
      if (pesadas > 2 || franjas > 5 && performance.now() - inicio > 9000) { console.warn("Este equipo dibuja el cielo muy lento: se usa el ya pintado."); raiz.dataset.foto = "si"; respaldo(); return; }
      if (completa && performance.now() - inicio > 3500) break;
    }
    pintarCiudad(S); pintarEscena(S); await terminar(); if (mio !== turno || !gl) return;
    vestir(S); mostrarEscena(); escena = S; listo = true; raiz.dataset.motor = "gl"; pintarPiezas();
  }
  /* Espera, sin detener la pagina, a que se termine lo que se pidio dibujar. Devuelve cuantos ms tardo. */
  async function terminar() {
    const aqui = gl, s = aqui.fenceSync(aqui.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); aqui.flush();
    do { await cuadro(); } while (aqui === gl && !aqui.isContextLost() && aqui.getSyncParameter(s, aqui.SYNC_STATUS) !== aqui.SIGNALED && performance.now() - t < 5000);
    aqui.deleteSync(s); return performance.now() - t;
  }
  function respaldo() { gl = null; listo = false; raiz.dataset.motor = "css"; if (actual) vestir(componer(actual.hora, actual.clima, actual.fecha)); }

  /* Al desplazar hay que repintar el vidrio visible. Nivel 0: a toda resolucion.
     1: a media resolucion mientras se mueve. 2: solo al detenerse. Si el equipo no
     alcanza a dibujar a tiempo, baja de nivel solo. */
  let nivel = CELULAR ? 1 : 0, moviendo = false, quieto = 0, antes = 0, lentos = 0;
  function alMover() {
    clearTimeout(quieto); quieto = setTimeout(() => { moviendo = false; antes = 0; pedir(); }, 130); moviendo = true;
    if (nivel < 2) pedir();
  }
  function vigilar(t) { if (!moviendo) return; if (antes) { lentos = t - antes > 27 ? lentos + 1 : 0; if (lentos > 8 && nivel < 2) { nivel++; lentos = 0; } } antes = t; }

  let probado = false, perdidas = 0;
  function encenderUnaVez() {
    if (probado) return; probado = true; let ok = false;
    try { ok = !matchMedia("(prefers-reduced-transparency: reduce)").matches && encender(); } catch (e) { console.warn("Sin cielo en WebGL:", e.message); }
    if (!ok) { gl = null; raiz.dataset.foto = "si"; }
  }
  function iniciar() {
    lienzo = document.getElementById("cielo"); ctx = lienzo.getContext("2d");
    document.querySelectorAll("[data-vidrio]").forEach(registrar); addEventListener("scroll", alMover, { passive: true });
    let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { const v = vista.w, h = vista.h; medir(); if (actual && (vista.w !== v || Math.abs(vista.h - h) > 90)) poner(actual); else pedir(); }, 180); });
  }
  return {
    iniciar, poner, registrar, pedir,
    /* Solo los colores de la hora, al instante: para el primer dibujo. */
    vestir({ hora, clima }) { medir(); vestir(componer(hora, clima, Date.now())); },
    /* La imagen de un objeto cambio (otro agente, otro disco): se vuelve a leer. */
    renovar(el) { const v = objetos.get(el); if (v && gl) for (const x of [v.n, v.b]) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } objetos.delete(el); pedir(); }
  };
})();
