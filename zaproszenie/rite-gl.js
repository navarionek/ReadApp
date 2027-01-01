/* ----------------- Przysięga krwią: shadery i podstawy WebGL2 ----------------- */
// Kamera patrzy na biurko z góry, przechylona o 28° (tak samo wyrenderowane są pióro i kałamarz), bez perspektywy.
// Jednostka świata = piksel CSS na blacie: x w prawo, y w głąb biurka, z do góry. Światło świecy z lewej od góry.
export const TILT = (28 * Math.PI) / 180;
export const COS = Math.cos(TILT);
export const SIN = Math.sin(TILT);
export const CORE = 14;  // promień pustego środka wałka zwoju

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;

const NOISE = `
// Losowość na liczbach całkowitych: prostsza, na ułamkach, powtarzała wzory
float hash(vec2 p){ uvec2 q=floatBitsToUint(p+0.)*1664525u+1013904223u; q.x+=q.y*1664525u; q.y+=q.x*1664525u; q^=q>>16u; q.x+=q.y*1664525u; q.y+=q.x*1664525u; q^=q>>16u; return float(q.x>>8u)*5.9604645e-8; }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
`;

// Wspólne światło: świeca (migocze) i słaby, chłodny odblask nocy z prawej
const LIGHT = `
uniform vec3 uLamp; uniform float uReach; uniform float uFlick;
const vec3 WARM=vec3(1.,.75,.50);
vec3 lit(vec3 P, vec3 N, float wrap){
  vec3 d=uLamp-P; float a=1./(1.+dot(d,d)/(uReach*uReach));
  float k=max((dot(N,normalize(d))+wrap)/(1.+wrap),0.);
  return WARM*k*a*3.5*uFlick + vec3(.050,.046,.060)*(.6+.4*N.z);
}
// Mokry połysk: ostre odbicie płomienia i miękka poświata okna
vec3 gloss(vec3 P, vec3 N, float sharp){
  vec3 V=vec3(0.,-${SIN.toFixed(5)},${COS.toFixed(5)}); vec3 L=normalize(uLamp-P); vec3 H=normalize(L+V);
  float f=.04+.96*pow(1.-max(dot(N,V),0.),5.);
  float s=pow(max(dot(N,H),0.),sharp)*sharp*.018;
  vec3 R=reflect(-V,N); float w=smoothstep(.93,.985,dot(R,normalize(vec3(.62,.35,.60))));
  return WARM*s*uFlick*(.5+f*6.) + vec3(.70,.74,.90)*w*.11;
}
vec3 film(vec3 c){ c=max(c,0.); c=(c*(2.3*c+.05))/(c*(2.2*c+.55)+.12); return pow(clamp(c,0.,1.),vec3(1./2.2)); }
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
// Krew na podłożu: prawo Beera, więc cienka jest czerwona, a gruba prawie czarna; zaschnięta brązowieje
vec3 through(float wet, float dry){ return exp(-(wet*vec3(.98,6.6,6.8)+dry*vec3(1.05,3.5,3.7))); }
`;

const QUAD_VS = `${HEAD}
in vec2 a; out vec2 v; void main(){ v=a; gl_Position=vec4(a*2.-1.,0.,1.); }`;

/* ----- Blat ----- */
const DESK_FS = `${HEAD}${NOISE}${LIGHT}
in vec2 v; out vec4 o;
uniform vec2 uSize; uniform sampler2D uWood,uWoodN; uniform vec4 uBox; uniform vec4 uCast; uniform vec3 uTurn;
uniform vec4 uSpots[10]; uniform float uCam,uTime;
void main(){
  vec2 s=(v-.5)*uSize+vec2(0.,uCam); vec2 p=vec2(s.x,s.y/${COS.toFixed(5)});
  vec2 q=p/640.+vec2(.31,.17);
  vec3 t=texture(uWoodN,q).xyz*2.-1.; float det=fbm(p*vec2(.035,.5)); float fine=noise(p*vec2(.25,2.6));
  vec3 N=normalize(vec3(t.x*1.1+(fine-.5)*.10,t.y*1.1+(det-.5)*.22,1.));
  vec3 alb=lin(texture(uWood,q).rgb)*vec3(1.05,.72,.52)*(.72+.5*det+.16*fine);
  vec3 P=vec3(p,0.);
  // Cień zwoju: im wyżej zwój, tym dalej i miękcej
  vec2 w=p-uCast.xy; float ca=cos(uTurn.x),sa=sin(uTurn.x); w=vec2(ca*w.x+sa*w.y,-sa*w.x+ca*w.y)/uTurn.y;
  vec2 d=abs(w-uBox.xy)-uBox.zw; float sd=length(max(d,0.))+min(max(d.x,d.y),0.);
  float shade=1.-uTurn.z*(1.-smoothstep(-uCast.w*.9,uCast.w,sd));
  vec3 c=alb*lit(P,N,.15)*shade+gloss(P,N,34.)*.10*shade;
  for(int i=0;i<10;i++){ vec4 k=uSpots[i]; if(k.z<=0.) continue;
    vec2 e=p-k.xy; float r=length(e); if(r>k.z*3.) continue;
    float an=atan(e.y,e.x); float edge=k.z*(1.+.16*sin(an*3.+k.w)+.10*sin(an*7.+k.w*3.)); float h=1.-smoothstep(edge*.72,edge,r);
    float m=smoothstep(edge+.8,edge-.8,r); vec3 n=normalize(vec3(e/edge*(1.-h)*2.2*step(.01,m),1.));
    c=mix(c,alb*.35*through(.9,.3)*lit(P,n,.3)+vec3(.045,.001,.001)*lit(P,n,.4)+gloss(P,n,160.)*shade,m); }
  vec2 g=v*2.-1.; c*=1.-.42*smoothstep(.55,1.45,length(g*vec2(.85,.95)));
  c*=smoothstep(.88,.50,s.y/uSize.y);  // nad biurkiem jest już tylko ciemność
  o=vec4(film(c)+(hash(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.018,1.);
}`;

/* ----- Archiwum centrali ----- */
// Gotowy render półek; uMid to środek obrazka, uPitch odstęp półek w pikselach
export const ARCHIVE = { w: 1400, h: 1820, pitch: 245.95 };
const ARCHIVE_FS = `${HEAD}${NOISE}
in vec2 v; out vec4 o; uniform vec2 uSize,uMid; uniform sampler2D uMap; uniform float uCam,uPitch,uFlick,uTime,uFloor;
void main(){
  vec2 w=(v-.5)*uSize+vec2(0.,uCam); if(w.y<uFloor-uSize.y*.45) discard; vec2 s=w-uMid;
  vec3 c=texture(uMap,.5+vec2(s.x,-s.y)*vec2(${ARCHIVE.pitch / ARCHIVE.w},${ARCHIVE.pitch / ARCHIVE.h})/uPitch).rgb;
  c*=1.+(uFlick-1.)*1.5; c*=.90+.22*noise(s*vec2(.55,.9))*noise(s*.13+4.);
  vec2 g=v*2.-1.; c*=1.-.45*smoothstep(.6,1.5,length(g*vec2(.9,.95)));
  c*=smoothstep(uFloor-uSize.y*.42,uFloor,w.y); o=vec4(c+(hash(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.018,1.);
}`;

/* ----- Zwój ----- */
// Arkusz ma długość uLen; między uRoll.x a uRoll.y leży płasko, a poza tym nawija się spiralą na górny i dolny wałek
const SHEET_VS = `${HEAD}${NOISE}
in vec2 a; uniform vec2 uSize,uSheet; uniform vec4 uRoll; uniform vec3 uFly; uniform vec2 uPivot; uniform float uTurnA; 
out vec3 vP,vN; out vec2 vS;
const float R0=${CORE}.,T=2.3,PI=3.14159265;
vec3 at(float u,float s){
  float x=(u-.5)*uSheet.x; float y,z=0.; float sway=(noise(vec2(u*3.,uRoll.y*.004))-.5)*3.*smoothstep(0.,60.,uRoll.y-uRoll.x);
  float A=uRoll.x,B=uRoll.y+sway; float top=uRoll.z;
  if(s<A){ float q=sqrt(R0*R0+A*T/PI); float r=sqrt(max(q*q-(A-s)*T/PI,1.)); float f=2.*PI/T*(q-r); y=top+r*sin(f); z=q-r*cos(f); }
  else if(s>B){ float rest=uSheet.y-B; float q=sqrt(R0*R0+rest*T/PI); float r=sqrt(max(q*q-(s-B)*T/PI,1.)); float f=2.*PI/T*(q-r); y=top-(B-A)-r*sin(f); z=q-r*cos(f); }
  else { y=top-(s-A); float e=smoothstep(0.,50.,min(s-A,B-s)); float h=abs(u*2.-1.);
    z=e*(3.2*noise(vec2(u*3.1,s*.011))+5.*pow(h,7.)*(.4+noise(vec2(s*.02,4.)))); }
  return vec3(x,y,z);
}
void main(){
  float s=a.y*uSheet.y; vec3 p=at(a.x,s); vec3 dx=at(a.x+.01,s)-at(a.x-.01,s); vec3 ds=at(a.x,s+.6)-at(a.x,s-.6);
  vN=normalize(cross(ds,dx)); vP=p; vS=vec2(a.x*uSheet.x,s);
  vec2 q=vec2(p.x,p.y*${COS.toFixed(5)}+p.z*${SIN.toFixed(5)})-uPivot; float c=cos(uTurnA),n=sin(uTurnA);
  q=vec2(c*q.x-n*q.y,n*q.x+c*q.y)*uFly.z+uPivot+uFly.xy;
  gl_Position=vec4(q/uSize*2.,-(p.z*${COS.toFixed(5)}-p.y*${SIN.toFixed(5)})/3000.,1.);
}`;
const SHEET_FS = `${HEAD}${NOISE}${LIGHT}
in vec3 vP,vN; in vec2 vS; out vec4 o;
uniform vec2 uSheet; uniform vec4 uRoll; uniform vec2 uInk; uniform sampler2D uSkin,uSkinH,uText,uBlood; uniform vec2 uCell,uShift; uniform float uDim;
void main(){
  float side=min(vS.x,uSheet.x-vS.x), ends=min(vS.y,uSheet.y-vS.y); float k=(vS.x<uSheet.x*.5?0.:40.)+uShift.x*70.;
  float rag=2.2+4.5*fbm(vec2(vS.y*.045+k,k))*1.3+5.*pow(noise(vec2(vS.y*.021+k,9.)),6.)*3.; float e=min(side-rag,ends-2.);
  if(e<0.) discard;
  bool front=dot(vN,vec3(0.,-${SIN.toFixed(5)},${COS.toFixed(5)}))>0.; vec3 N=front?vN:-vN;
  vec2 uv=vS/vec2(470.,671.)/max(1.,uSheet.x/470.)+uShift; if(!front) uv=uv*1.1+.37;
  vec2 tx=1./vec2(896.,1280.); float h0=texture(uSkinH,uv).r, hx=texture(uSkinH,uv+vec2(tx.x*1.5,0.)).r-h0, hy=texture(uSkinH,uv+vec2(0.,tx.y*1.5)).r-h0;
  vec3 X=normalize(vec3(1.,0.,0.)-N*N.x), Y=cross(N,X); N=normalize(N-X*hx*2.1+Y*hy*2.1);
  vec3 alb=lin(texture(uSkin,uv).rgb); if(!front) alb*=vec3(.74,.66,.56);
  float burn=1.-smoothstep(0.,10.+9.*noise(vS*.06),e); alb=mix(alb,alb*vec3(.30,.16,.08),burn*.85); alb*=1.-.6*exp(-e*1.1);
  float fl=vS.y-uRoll.x; vec2 iv=vec2(vS.x/uSheet.x,(fl)/uInk.y); float shade=1.;
  vec3 wetN=N; float wet=0.,dry=0.; vec3 sp=vec3(0.);
  if(front&&iv.y>0.&&iv.y<1.){
    float t=texture(uText,iv).a; alb*=mix(vec3(1.),vec3(.060,.024,.012),min(1.,t*(1.05+.45*noise(vS*.35)))*(.93+.07*h0));
    vec4 b=texture(uBlood,iv); float l=texture(uBlood,iv-vec2(uCell.x,0.)).r,r=texture(uBlood,iv+vec2(uCell.x,0.)).r,u=texture(uBlood,iv-vec2(0.,uCell.y)).r,d=texture(uBlood,iv+vec2(0.,uCell.y)).r;
    wet=b.r; dry=b.g*(.82+.5*h0*.7); float w=smoothstep(.06,.50,wet);
    wetN=normalize(mix(N,vec3(0.,0.,1.),w*.8)+vec3((l-r),-(u-d),0.)*1.9*w); 
    alb*=through(wet*2.3+dry*w*.6,dry*(1.-w*.6)); sp=gloss(vP,wetN,260.)*w*w*.62*smoothstep(.42,.70,noise(vS*.11)+.22*wet); N=normalize(mix(N,wetN,w));
  }
  // Wałki rzucają cień na płaską część
  float B=uRoll.y; if(vS.y>uRoll.x&&vS.y<B){ float q0=sqrt(${CORE * CORE}.+uRoll.x*.73),q1=sqrt(${CORE * CORE}.+max(uSheet.y-B,0.)*.73);
    shade*=mix(.34,1.,smoothstep(0.,2.5*q0,vS.y-uRoll.x)); shade*=mix(.42,1.,smoothstep(0.,1.25*q1,B-vS.y)); }
  else { float up=clamp(vP.z/22.,0.,1.); shade*=mix(.20,1.,up)*(.22+.90*smoothstep(-.75,.85,N.y*.62+N.z*.60-N.x*.2)); if(front) shade*=.30; }
  vec3 c=alb*lit(vP,N,.35)*shade*.92+sp*shade+gloss(vP,N,16.)*.020*shade;
  o=vec4(film(c*uDim),1.);
}`;

/* ----- Krew: rozlewa się, wsiąka w skórę i zasycha ----- */
// r = warstwa płynna, g = to, co wsiąkło
const FLOW_FS = `${HEAD}
in vec2 v; out vec4 o; uniform sampler2D uState,uSkinH; uniform vec2 uCell,uInk; uniform float uKeep;
void main(){
  vec4 c=texture(uState,v); float h=texture(uSkinH,v*uInk/vec2(470.,671.)).r; float r=c.r,g=c.g,f=0.,w=0.,m=0.;
  for(int i=0;i<4;i++){ vec2 d=i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1); vec4 n=texture(uState,v+d*uCell);
    f+=(n.r-c.r)*.21*smoothstep(.34,1.1,max(n.r,c.r)); m=max(m,abs(n.r-c.r));
    w+=max(0.,n.g-c.g-.10)*step(.015,n.r)*(.004+.13*smoothstep(.54,.78,h)); }
  r+=f; float s=min(r,.0016+.0042*r); r-=s; g+=s*1.25+w+m*.0035*step(.01,c.r);
  o=vec4(max(r,0.),min(g,1.5),0.,1.)*uKeep;
}`;
// Kreska: odcinki o zmiennej grubości, łączone przez MAX
const INK_VS = `${HEAD}
in vec2 a; in vec4 seg; in vec3 rad; uniform vec2 uInk; out vec2 p; flat out vec4 s; flat out vec3 r;
void main(){ vec2 d=seg.zw-seg.xy; float l=length(d); vec2 t=l>.001?d/l:vec2(1,0),n=vec2(-t.y,t.x); float m=max(rad.x,rad.y)+1.5;
  p=mix(seg.xy-t*m,seg.zw+t*m,a.x)+n*(a.y*2.-1.)*m; s=seg; r=rad; gl_Position=vec4(p/uInk*2.-1.,0.,1.); }`;
const INK_FS = `${HEAD}${NOISE}
in vec2 p; flat in vec4 s; flat in vec3 r; out vec4 o;
void main(){ vec2 d=s.zw-s.xy; float t=clamp(dot(p-s.xy,d)/max(dot(d,d),1e-4),0.,1.); float R=mix(r.x,r.y,t);
  float e=length(p-s.xy-d*t)/max(R*(.86+.28*noise(p*.9)),.1); float h=sqrt(max(1.-e*e,0.));
  float skip=smoothstep(.0,.35,r.z)>.99?1.:step(1.-r.z*2.6,noise(p*vec2(.5,.9)));
  o=vec4(h*r.z*skip,smoothstep(1.,.7,e)*r.z*.10*skip,0.,0.); }`;
const MASK_FS = `${HEAD}
in vec2 v; out vec4 o; uniform sampler2D uMask; uniform vec2 uWin; void main(){ float m=texture(uMask,v).a*smoothstep(uWin.y,uWin.y-.006,v.x)*step(uWin.x,v.x); o=vec4(m*.62,m*.10,0.,0.); }`;

/* ----- Gotowe rendery: kałamarz, pióro i jego cień ----- */
const SPRITE_VS = `${HEAD}
in vec2 a; uniform vec2 uSize,uAt,uPin,uBox; uniform vec3 uPose; uniform vec2 uSquash; out vec2 v,p; out float far;
void main(){ v=a; vec2 q=(a-uPin)*uBox; float r=length(q)/max(uBox.y,1.); far=r; float w=uPose.x+uPose.y*r*r; float c=cos(w),s=sin(w);
  q=vec2(c*q.x-s*q.y,s*q.x+c*q.y)*uPose.z*uSquash; p=uAt+q; gl_Position=vec4(p/uSize*2.,0.,1.); }`;
const SPRITE_FS = `${HEAD}${NOISE}
in vec2 v,p; in float far; out vec4 o; uniform sampler2D uMap,uTip; uniform vec4 uTipBox; uniform float uWet,uCut,uGain,uShadow,uRip,uTime; uniform vec4 uMouth; uniform vec3 uTint; uniform float uSoft;
void main(){
  vec2 t=vec2(v.x,1.-v.y);
  if(uShadow>0.){ float a=textureLod(uMap,t,uSoft*(1.5+far*6.5)).a; o=vec4(0.,0.,0.,a*uShadow*(1.-uSoft*far*.62)); return; }
  vec4 c=texture(uMap,t);
  if(uWet>0.){ vec2 k=(t-uTipBox.xy)/uTipBox.zw; if(k.x>0.&&k.y>0.&&k.x<1.&&k.y<1.) c=mix(c,texture(uTip,k),uWet*smoothstep(0.,.12,min(min(k.x,k.y),min(1.-k.x,1.-k.y)))); }
  if(uCut>-9000.&&p.y<uCut) c*=0.;
  // Fale na powierzchni krwi po zanurzeniu
  if(uMouth.z>0.){ vec2 e=(t-uMouth.xy)/uMouth.zw; float d=length(e); if(d<1.){ float w=sin(d*22.-uTime*13.)*exp(-uRip*2.3)*(1.-d)*min(1.,uRip*9.); c.rgb+=c.a*(max(w,0.)*vec3(.42,.13,.09)-max(-w,0.)*vec3(.16,.02,.02)); } }
  c.rgb*=uGain*uTint; o=c;
}`;
// Kropla w locie
const DROP_FS = `${HEAD}
in vec2 v,p; in float far; out vec4 o; uniform float uGain;
void main(){ vec2 e=(v-.5)*2.; e.x*=1.+.55*max(e.y,0.); float d=length(e); if(d>1.) discard; float z=sqrt(1.-d*d); vec3 N=vec3(e,z);
  float s=pow(max(dot(N,normalize(vec3(-.45,.5,.9))),0.),60.); vec3 c=vec3(.34,.012,.010)*(.35+.65*z)+vec3(1.,.8,.62)*s; float a=smoothstep(1.,.85,d); o=vec4(c*uGain,1.)*a; }`;
/* ----- Lak ----- */
const WAX_FS = `${HEAD}${NOISE}${LIGHT}
in vec2 v,p; in float far; out vec4 o; uniform sampler2D uMap; uniform vec3 uTint; uniform float uTurnW,uDim;
void main(){ vec2 t=vec2(v.x,1.-v.y); vec4 m=texture(uMap,t); float a=smoothstep(.10,.16,m.r); if(a<=0.) discard; float k=1./512.;
  float hx=texture(uMap,t+vec2(k,0.)).r-texture(uMap,t-vec2(k,0.)).r, hy=texture(uMap,t+vec2(0.,k)).r-texture(uMap,t-vec2(0.,k)).r;
  vec2 g=vec2(-hx,hy)*11.; float c=cos(uTurnW),s=sin(uTurnW); g=vec2(c*g.x-s*g.y,s*g.x+c*g.y); g+=(vec2(noise(v*26.),noise(v*26.+9.))-.5)*.14; vec3 N=normalize(vec3(g,1.));
  vec3 P=vec3(p,30.); float deep=smoothstep(.25,.75,m.r); vec3 tint=uTint/(1.+1.1*dot(uTint,vec3(.21,.72,.07))); vec3 col=tint*lit(P,N,.10)*(.10+.38*deep)+gloss(P,N,60.)*.55; o=vec4(film(col*uDim),1.)*a; }`;

/* ----- Wrota ----- */
// Render zamkniętych wrót (20 × 10 jednostek) i zamek w sześciu klatkach: rygle od schowanych do wysuniętych, koło
// obrócone o kolejne 7,5°. Koło po 45° wygląda tak samo, więc klatki wystarczą na cały obrót.
// uSide: -1 lewe skrzydło, 1 prawe. uPart: 0 skrzydło, 1 jego brzeg, 2 cień, który rzucają na archiwum.
const DOOR_VS = `${HEAD}
in vec2 a; out vec2 v; out vec2 u; uniform vec2 uSize,uJolt; uniform float uSide,uAngle,uPart,uUnit;
void main(){
  v=a; float w=uSize.x*.5+14.,c=cos(uAngle),s=sin(uAngle),D=max(uSize.x,uSize.y)*1.1,T=.55*uUnit; vec3 p;
  if(uPart>1.5){ gl_Position=vec4(a*2.-1.,0.,1.); u=vec2(0.); return; }
  if(uPart<.5) p=vec3(-w+a.x*w*c,0.,a.x*w*s); else p=vec3(-w+w*c+a.x*T*s,0.,w*s-a.x*T*c);
  p.y=(a.y-.5)*(uSize.y+24.); p.x*=-uSide;
  u=vec2(uSide*(1.-a.x)*w,p.y)/uUnit;
  gl_Position=vec4(vec2(p.x,p.y)/uSize*2.+uJolt/uSize*2.*(1.-p.z/D),0.,1.-p.z/D); }`;
const DOOR_FS = `${HEAD}${NOISE}
in vec2 v,u; out vec4 o; uniform sampler2D uMap,uLock; uniform vec2 uSize; uniform float uBolts[8]; uniform float uGear,uAngle,uPart,uFlick,uLeak,uDust,uTime,uShade,uUnit;
vec2 gx,gy;  // własne pochodne, bo na granicy klatek automatyczne skaczą i widać kreskę
vec3 cell(vec2 t,float k){ k=clamp(k,0.,5.); vec2 c=vec2(mod(k,3.),floor(k/3.)); return textureGrad(uLock,(c+clamp(t,.002,.998))/vec2(3.,2.),gx,gy).rgb; }
vec3 frames(vec2 t,float x){ float k=floor(x); return mix(cell(t,k),cell(t,k+1.),x-k); }
void main(){
  if(uPart>1.5){ o=vec4(0.,0.,0.,uShade); return; }
  float open=clamp(uAngle/1.3,0.,1.); gx=dFdx(u)/vec2(13.8,-9.2); gy=dFdy(u)/vec2(13.8,-9.2);
  if(uPart>.5){ vec3 c=vec3(.20,.105,.045)*(.55+.9*noise(vec2(v.x*9.,v.y*3.)))*(.7+.5*noise(vec2(v.x*40.,v.y*6.))); c*=mix(1.5,.35,v.x)*uFlick; o=vec4(c,1.); return; }
  vec3 c=texture(uMap,vec2(.5+u.x/20.,.5-u.y/10.)).rgb; float r=length(u);
  if(r<2.28){
    vec2 t=vec2(.5+u.x/4.6,.5-u.y/4.6); vec3 m;
    if(r<1.145){ float x=uGear*6.; m=x>5.?mix(cell(t,5.),cell(t,0.),x-5.):frames(t,x); }
    else { float q=mod(1.5707963-atan(u.y,u.x),6.2831853)/.78539816; m=frames(t,uBolts[int(min(floor(q),7.))]*5.); }
    c=mix(c,m,smoothstep(2.28,2.20,r)); }
  // Otwarte skrzydło stoi bokiem do świecy, a od środka oświetla je archiwum
  c*=mix(1.,.38,smoothstep(0.,1.,open)); c+=vec3(.34,.15,.04)*open*smoothstep(2.2,0.,abs(u.x))*.5;
  float e=abs(u.x)*uUnit; c+=vec3(1.,.62,.24)*uLeak*(exp(-e*.55)*1.3+exp(-e*.045)*.16)*(.75+.5*noise(vec2(u.y*1.7,uTime*2.)))*step(2.16,r)+vec3(1.,.55,.2)*uLeak*.05*exp(-r*.6);
  // Kurz po trzaśnięciu
  float puff=noise(u*1.3+vec2(0.,uDust*.8))*.6+noise(u*3.1-vec2(uDust*.5,-uDust))*.4; c+=vec3(.50,.38,.25)*smoothstep(.25,.9,puff)*exp(-abs(u.x)/(.5+uDust*2.6))*exp(-uDust*1.7)*min(uDust*9.,1.)*.75;
  vec2 g=vec2(u.x*uUnit/uSize.x,u.y*uUnit/uSize.y)*2.; c*=(1.-.5*smoothstep(.55,1.45,length(g*vec2(.85,.95))))*(1.+(uFlick-1.)*1.2);
  o=vec4(c+(hash(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.018,1.);
}`;
const SPARK_VS = `${HEAD}
in vec4 k; uniform vec2 uSize; uniform float uDpr; out float h; void main(){ h=k.w; gl_Position=vec4(k.xy/uSize*2.,0.,1.); gl_PointSize=k.z*uDpr; }`;
const SPARK_FS = `${HEAD}
in float h; out vec4 o; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=exp(-d*d*5.)*h; o=vec4(vec3(1.,.52,.14)*a*1.5,0.); }`;

/* ----- Narzędzia ----- */
function program(gl, vs, fs, attribs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`shader: ${gl.getShaderInfoLog(s)}`);
    gl.attachShader(p, s);
  }
  attribs.forEach((name, i) => gl.bindAttribLocation(p, i, name));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`program: ${gl.getProgramInfoLog(p)}`);
  const at = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const u = gl.getActiveUniform(p, i);
    at[u.name.replace('[0]', '')] = { loc: gl.getUniformLocation(p, u.name), type: u.type };
  }
  // use({ uNazwa: liczba | tablica | tekstura }): tekstury dostają kolejne miejsca
  const use = values => {
    gl.useProgram(p);
    let unit = 0;
    for (const [name, value] of Object.entries(values)) {
      const u = at[name];
      if (!u) continue;
      if (u.type === gl.SAMPLER_2D) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, value);
        gl.uniform1i(u.loc, unit++);
      } else if (u.type === gl.FLOAT) gl.uniform1fv(u.loc, [value].flat());
      else if (u.type === gl.FLOAT_VEC2) gl.uniform2fv(u.loc, value);
      else if (u.type === gl.FLOAT_VEC3) gl.uniform3fv(u.loc, value);
      else gl.uniform4fv(u.loc, value);
    }
  };
  return use;
}

export function makeTexture(gl, source, { repeat = false, premultiply = false } = {}) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premultiply);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const wrap = repeat ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}

// Para tekstur do symulacji: z jednej czytamy, do drugiej piszemy
export function makePair(gl, w, h) {
  const side = () => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('fbo');
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo };
  };
  const pair = { w, h, now: side(), next: side() };
  pair.swap = () => { [pair.now, pair.next] = [pair.next, pair.now]; };
  pair.free = () => [pair.now, pair.next].forEach(x => { gl.deleteTexture(x.tex); gl.deleteFramebuffer(x.fbo); });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return pair;
}

export function makePrograms(gl) {
  return {
    desk: program(gl, QUAD_VS, DESK_FS, ['a']),
    sheet: program(gl, SHEET_VS, SHEET_FS, ['a']),
    flow: program(gl, QUAD_VS, FLOW_FS, ['a']),
    ink: program(gl, INK_VS, INK_FS, ['a', 'seg', 'rad']),
    mask: program(gl, QUAD_VS, MASK_FS, ['a']),
    sprite: program(gl, SPRITE_VS, SPRITE_FS, ['a']),
    drop: program(gl, SPRITE_VS, DROP_FS, ['a']),
    wax: program(gl, SPRITE_VS, WAX_FS, ['a']),
    door: program(gl, DOOR_VS, DOOR_FS, ['a']),
    archive: program(gl, QUAD_VS, ARCHIVE_FS, ['a']),
    spark: program(gl, SPARK_VS, SPARK_FS, ['k']),
  };
}

// Siatka cols × rows na kwadracie 0–1
export function makeGrid(gl, cols, rows) {
  const points = [];
  for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++) points.push(x / cols, y / rows);
  const index = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * (cols + 1) + x;
      index.push(i, i + 1, i + cols + 1, i + 1, i + cols + 2, i + cols + 1);
    }
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return () => {
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
  };
}
