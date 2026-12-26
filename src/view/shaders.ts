import { pondGlsl } from '../sim/pond.ts';
/** Alle GLSL. Assen: x rechts, y omhoog, z van de oever af. */
const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
`;
/** Licht en weer, gedeeld door alle programma's (zie `weather.ts`). */
const LIGHT = `
layout(std140) uniform Light { vec4 L_sun,L_sunc,L_sky,L_far,L_glow,L_zen,L_mid,L_hor,L_dark,L_lit; };
#define SUN L_sun.xyz
#define DISC L_sun.w
#define SUNC L_sunc.rgb
#define SKYL L_sky.rgb
#define HZ L_sky.w
#define WIND L_far.w
#define RAIN L_glow.w
#define FL (SKYL*.55+SUNC*vec3(.45,.68,1.25))
`;
const COMMON = `${LIGHT}
vec3 finish(vec3 c){
  c *= .80*L_sunc.w; c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.06);
  c = (c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14);
  return pow(clamp(c,0.,1.), vec3(1./2.2));
}
uniform float hdr;
vec3 show_(vec3 c){ return hdr>.5?sqrt(clamp(c/4.,0.,1.)):finish(c); }
vec3 hazeAt(vec3 v){ float g=pow(max(dot(normalize(vec3(v.x,0.,v.z)),normalize(vec3(SUN.x,0.,SUN.z))),0.),24.); return mix(L_far.rgb,L_glow.rgb,g)*.82; }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p,int n){ float a=.5,s=0.; for(int i=0;i<n;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
`;
/** Kleur van het water zelf, donkerder naar de diepte. */
const UWFOG = `
vec3 uwFog(float y){ return mix(vec3(.030,.052,.026),vec3(.20,.235,.10),smoothstep(-3.2,.1,y))*FL; }
`;
/** Panorama rondom: u = hoek, v = hoogte met extra resolutie bij de horizon. */
const ENVMAP = `
const float AZ = 3.14159265;
const float S0 = -0.07, S1 = 1.5;
vec2 envUv(float az,float s){ return vec2(az/(2.*AZ)+.5, pow(clamp((s-S0)/(S1-S0),0.,1.),1./1.8)); }
/** Lucht uit het panorama; boven de bomen drijven de wolken langzaam door. */
vec3 skyAt(sampler2D env,float az,float s,float lod,float T){ vec3 a=textureLod(env,envUv(az,s),lod).rgb; float k=mix(smoothstep(.15,.30,s),smoothstep(.62,.85,s),L_lit.w); if(k<=0.) return a; // achter bergen en torens staat de lucht stil
  float sp=T*(.006+.008*WIND), p=fract(sp), q=fract(sp+.5), am=.075; vec3 b=mix(textureLod(env,envUv(az+(p-.5)*am,s),lod).rgb,textureLod(env,envUv(az+(q-.5)*am,s),lod).rgb,abs(p*2.-1.)); return mix(a,b,k); }
`;

export const QUAD_VS = `${HEAD}
out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

export const ENV_FS = `${HEAD}${COMMON}${ENVMAP}
in vec2 uv; out vec4 o;
vec3 sky(float az,float s){
  vec3 d=normalize(vec3(sin(az),s,cos(az)));
  float m=max(dot(d,SUN),0.), e=max(s,0.);
  vec3 hor=mix(L_hor.rgb,L_glow.rgb*.94,pow(m,5.));
  vec3 c=mix(hor,mix(L_mid.rgb,mix(L_mid.rgb,L_glow.rgb,.42),pow(m,8.)),smoothstep(0.,.34,e));
  c=mix(c,L_zen.rgb,smoothstep(.18,1.2,e));
  // Sterren
  if(L_dark.w>0.&&e>.06){ vec2 g=vec2(az*46.,atan(e)*46.); vec2 id=floor(g); float h=h21(id); vec2 f=fract(g)-.5-.7*(vec2(h21(id+3.),h21(id+8.))-.5); c+=vec3(.75,.82,1.)*L_dark.w*step(.80,h)*smoothstep(.045+.035*fract(h*37.),0.,length(f*vec2(cos(atan(e)),1.)))*(.25+1.3*fract(h*91.))*smoothstep(.06,.3,e); }
  // Twee wolkenlagen op een vlak, met licht aan de zonkant
  vec2 p=vec2(sin(az),cos(az))/(e+.09);
  vec2 q=p*vec2(.55,.9)+vec2(3.1,1.7)+L_mid.w*vec2(1.7,-1.1); q+=.55*vec2(fbm(q*.7,4),fbm(q*.7+9.,4));
  float n=fbm(q*1.15,8), l=fbm(q*1.15+vec2(SUN.x*.36,.2),7), lo=mix(.72,.18,L_zen.w);
  float cov=smoothstep(lo,lo+.23,n)*mix(smoothstep(.02,.16,e),1.,smoothstep(.75,.95,L_zen.w)*.8);
  float lit=clamp(.5+(n-l)*4.2,0.,1.);
  // Gesloten bewolking: grote zachte golven in plaats van losse randen
  float thick=smoothstep(.8,.95,L_zen.w); lit=mix(lit,clamp(.30+.9*(fbm(q*.55+3.,5)-.32)+.3*(n-l),0.,1.),thick);
  vec3 cl=mix(L_dark.rgb,L_lit.rgb,lit); cl=mix(cl,L_lit.rgb*1.18,pow(m,14.)*.7*(1.-thick)); cl=mix(cl,hor,thick*(1.-smoothstep(.0,.3,e))*.8);
  c=mix(c,cl,cov*.95);
  float ci=fbm(vec2(p.x*.5+p.y*.18,p.y*2.6)+4.+L_mid.w,7); c=mix(c,mix(L_hor.rgb,L_lit.rgb,.55),smoothstep(.5,.85,ci)*L_hor.w*smoothstep(.08,.3,e)*(1.-cov));
  float veil=1.-.75*cov; if(L_dark.w>.5){ vec2 q=vec2(az-atan(SUN.x,SUN.z),atan(e)-asin(SUN.y))*vec2(SUN.z,1.)*62.; float r=length(q); c+=vec3(1.05,1.02,.92)*smoothstep(1.03,.95,r)*(.62+.5*fbm(q*1.6+4.,4))*(1.-.6*cov)+SUNC*(exp(-r*.55)*.9+exp(-r*.10)*.35); }
  else c+=SUNC*DISC*(pow(m,900.)*14.*veil+pow(m,90.)*.85+pow(m,14.)*.24);
  return c;
}
// Boom: kroon van bollen met bladrand; geeft kleur en dekking
uniform vec4 land; // dichtheid, naaldbos, bosrand, kerktoren
vec4 tree(vec2 p,float id,float H,float W,out vec3 gb){
  float a=0.; vec3 col=vec3(0.); float zb=-9.; gb=vec3(.5,.5,.1);
  float leaf=fbm(p*5.5+id*3.,5), fine=vn(p*34.+id)*.6+vn(p*71.)*.4;
  for(int i=0;i<15;i++){
    float r1=h21(vec2(id,float(i))),r2=h21(vec2(float(i),id+4.)),r3=h21(vec2(id+7.,float(i)*1.7));
    float hh=.24+.68*r2; float con=step(h21(vec2(id,77.)),land.y*.75), wd=mix(W*(.95-.75*abs(hh-.5)*1.3),W*.95*(1.06-hh),con);
    vec2 c=vec2((r1-.5)*wd*1.35,H*hh); float R=H*(.13+.10*r3)*(1.1-.35*hh);
    vec2 q=(p-c)/R; float d=length(q)+(leaf-.48)*1.25+(fine-.5)*.42;
    float cv=smoothstep(1.,.93,d); if(cv<=0.) continue;
    float z=sqrt(max(0.,1.-min(d*d,1.)))*R+r3*W*.4;
    if(z<zb&&a>.9) continue;
    vec3 nn=normalize(vec3(q.x,q.y,sqrt(max(.02,1.-min(dot(q,q),1.)))*-1.));
    float dif=clamp(dot(nn,normalize(vec3(-.75,.55,.25)))*.5+.42,0.,1.);
    float clump=smoothstep(.3,.75,leaf*.7+fine*.35);
    vec3 k=mix(vec3(.018,.026,.012),vec3(.16,.145,.045),dif*clump*(.45+.6*hh));
    k*=mix(vec3(1.),vec3(.55,.68,.72),con); k+=vec3(.5,.3,.1)*smoothstep(.78,.98,d)*smoothstep(-.3,.7,-q.x+.4*q.y)*.55;
    gb=mix(gb,vec3(q.x*.5+.5,q.y*.5+.5,clump*(.35+.65*hh)),cv); col=mix(col,k,cv); a=max(a,cv); zb=max(zb,z);
  }
  float tr=smoothstep(.022*H,.014*H,abs(p.x+.02*H*sin(p.y*.7+id)))*step(0.,p.y)*step(p.y,H*.5);
  if(a<.5&&tr>0.){ gb=mix(vec3(.5+p.x*2.,.5,.12),gb,a); col=mix(vec3(.03,.024,.018),col,a); a=max(a,tr); }
  return vec4(col,a);
}
vec4 tree(vec2 p,float id,float H,float W){ vec3 g; return tree(p,id,H,W,g); }
void main(){
  float az=(uv.x-.5)*2.*AZ, s=S0+(S1-S0)*pow(uv.y,1.8);
  vec3 c=sky(az,s);
  float glow=pow(max(dot(normalize(vec3(sin(az),0.,cos(az))),normalize(vec3(SUN.x,0.,SUN.z))),0.),24.);
  vec3 haze=mix(L_far.rgb,L_glow.rgb,glow);
  if(land.w>2.5){ // daken van de stad en de hoge toren
    for(int L=0;L<2;L++){ float D=L==0?260.:150., x=(az+3.14159265)*D, y=s*D+1.75, cw=L==0?9.:7.; float id=floor(x/cw), q=h21(vec2(id,float(L)*9.+2.)), xx=fract(x/cw)*cw-cw*.5, H=9.+6.*q, g=H+max(0.,(cw*.5-abs(xx))*.95); float a=smoothstep(.12,-.12,y-g); vec3 k=mix(vec3(.17,.075,.05),vec3(.30,.27,.22),step(.72,fract(q*7.)))*(y>H?vec3(.45,.42,.45):vec3(1.)); vec2 wn=vec2(fract((xx+cw*.5)/1.7)-.5,fract(y/2.9)-.5); float pane=step(abs(wn.x),.22)*step(abs(wn.y),.3)*step(y,H-.4); k=mix(k,vec3(.05,.055,.06),pane); k*=FL*.8; k+=vec3(1.1,.6,.22)*pane*step(.55,h21(floor(vec2(x/1.7,y/2.9))))*smoothstep(.85,.3,SKYL.g)*.5; c=mix(c,mix(k,haze*.82,L==0?.55:.36),a); }
    float D=420., x=(az-.045)*D, y=s*D+1.75; float hw=y<42.?8.5:y<78.?6.8:y<100.?4.6:4.6*max(0.,(112.-y)/12.), a=smoothstep(.4,-.4,abs(x)-hw)*step(y,112.); vec3 k=mix(vec3(.24,.14,.095),vec3(.30,.27,.24),smoothstep(77.,79.,y))*(.75+.5*step(0.,x*SUN.x)); float slit=step(abs(abs(x)-hw*.42),hw*.17)*step(.25,fract(y/18.))*step(12.,y)*step(y,98.); k*=1.-.55*slit; c=mix(c,mix(k*FL,haze*.82,1.-exp(-.62*sqrt(HZ))),a); }
  for(int L=0;L<3;L++){
    float fl=float(L), D=L==0?430.:L==1?250.:150., nc=L==0?150.:L==1?120.:78.; float per=6.2831853*D, cell=per/nc;
    float x=(az+3.14159265)*D, y=s*D+1.75, mist=L==0?.88:L==1?.74:.52; vec4 t=vec4(0.);
    vec2 ring=vec2(cos(az),sin(az))*D;
    if(y<30.&&y>-3.) for(int k=-1;k<=1;k++){
      float ci=mod(floor(x/cell)+float(k)+nc,nc), id=ci+fl*571.; float q1=h21(vec2(id,fl+2.)), q2=h21(vec2(id,fl+8.)); if(q1<1.-(L==2?.55:.8)*land.x) continue;
      float H=9.+8.*q2, W=H*(.55+.3*q1);
      vec4 q=tree(vec2(x-(floor(x/cell)+float(k)+.5+(q1-.5)*.7)*cell,y),id,H,W); t=mix(t,vec4(q.rgb,1.),q.a);
    }
    t.rgb*=FL; float bh=land.z*4.*(.6+.8*fbm(ring*.05+fl*9.,4))+.6*vn(ring*1.1+fl)+.3*vn(ring*3.);
    float b=smoothstep(.12,-.05,y-bh); t=mix(t,vec4(mix(vec3(.03,.035,.018),vec3(.12,.11,.045),fbm(vec2(x*.5,y)*1.8,4))*FL,1.),b); mist=1.-pow(1.-mist,sqrt(HZ));
    vec3 k=mix(t.rgb,haze*.82,clamp(mist+exp(-max(y,0.)*.2)*.25,0.,.97)); c=mix(c,k,t.a);
  }
  // Kerktoren in de verte
  if(land.w>.5&&land.w<1.5){ float D=560., x=(az+.17)*D, y=s*D+1.75; float w=y<21.?3.1:y<23.?3.5:mix(3.1,.15,(y-23.)/21.), a=smoothstep(.35,-.35,abs(x)-w)*step(y,44.), nave=smoothstep(.35,-.35,abs(x+13.)-10.5)*step(y,8.+max(0.,5.5-abs(y-8.)*0.)*step(abs(x+13.),10.5)-max(0.,abs(x+13.)-7.)); vec3 k=mix(vec3(.16,.075,.05),vec3(.075,.085,.095),step(23.,y))*FL*(.8+.5*step(0.,-x*SUN.x)); if(abs(x)<.9&&y>14.&&y<18.) k*=.45; c=mix(c,mix(k,haze*.82,1.-exp(-D*.0016*HZ)),max(a,nave*.9)); }
  // Nevelsluier boven het water
  float yb=s*66.+1.75; c=mix(c,haze*.8,min(.20*HZ,.8)*exp(-pow(max(yb-.3,0.)*.62/sqrt(max(HZ,1.)),2.))*(.4+.9*fbm(vec2(cos(az),sin(az))*8.+yb*.4,4)));
  o=vec4(sqrt(clamp(c/4.,0.,1.)),1.);
}`;

export const waterFs = () => `${HEAD}${COMMON}${ENVMAP}${pondGlsl()}
in vec2 uv; out vec4 o;
uniform vec3 E,R,U,F; uniform vec2 K; uniform float T; uniform sampler2D env,noi,refl; uniform vec4 rings[20]; uniform float pola;
vec3 envAt(float az,float s,float lod){ vec3 q=skyAt(env,az,s,lod,T); return q*q*4.; }
/** Kringen van regendruppels. */
vec2 drops(vec2 p,float t){ vec2 s=vec2(0.); for(int i=0;i<3;i++){ float fi=float(i),c=.30+.17*fi; vec2 g=p/c+fi*7.3, id=floor(g); float h=h21(id+fi*13.), ph=t*(1.15+.3*h)+h*7.; float k=floor(ph), a=fract(ph); if(h21(id+k*3.1)>.62*RAIN) continue; vec2 q=fract(g)-.5-.42*(vec2(h21(id+k),h21(id+k+5.))-.5); float d=length(q)+1e-4, w=(d-a*.30)*c; s+=q/d*sin(w*150.)*exp(-w*w*1500.)*(1.-a)*(1.-a)*smoothstep(.5,.36,max(abs(fract(g.x)-.5),abs(fract(g.y)-.5))); } return s; }
/** Spiegelbeeld opzoeken langs een teruggekaatste straal. */
vec3 mirror(vec3 p,vec3 r,float lod){ vec3 q=p+vec3(r.x,-r.y,r.z)*26.-E; float w=max(dot(q,F),.5); vec2 c=vec2(dot(q,R)*K.x,dot(q,U)*K.y)/w*.5+.5; vec3 t=textureLod(refl,clamp(c,.004,.996),lod).rgb; return t*t*4.; }
vec2 slopes(vec2 p,float wind,out float fineAmp){ if(dot(FLOW,FLOW)>0.){ p-=FLOW*T*1.4; p+=.6*(texture(noi,p*.035).rg-.5)*6.; }
  vec2 s=vec2(0.); vec2 w=vec2(.35,-1.);
  s+=(texture(noi,p*.021+w*T*.006).rg-.5)*.055;
  s+=(texture(noi,p*vec2(.05,.065)+w*T*.013+.3).rg-.5)*.10*(.4+.6*wind);
  s+=(texture(noi,p*vec2(.13,.17)-vec2(-.4,.8)*T*.021).rg-.5)*.13*wind;
  s+=(texture(noi,p*vec2(.33,.45)+w*T*.05+.6).rg-.5)*.15*wind;
  s+=(texture(noi,p*vec2(.9,1.15)+w*T*.10).rg-.5)*.13*wind*wind;
  fineAmp=wind; return s;
}
// Waterlelies: rond blad met inkeping
vec4 pads(vec2 p){
  float wd=weed(p); float reg=wd<=0.?0.:smoothstep(.12,.75,wd+.7*(vn(p*vec2(.45,.5)+3.)-.5));
  if(reg<=0.) return vec4(0.);
  vec4 r=vec4(0.); vec2 g=p/.34, i=floor(g);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 c=i+vec2(x,y); float a=h21(c),b=h21(c+17.); if(a>reg*.82) continue;
    vec2 q=g-(c+.5+.55*(vec2(b,h21(c+5.))-.5)); float rad=.38+.26*h21(c+31.); q/=rad;
    float an=atan(q.y,q.x)-b*6.28, n=abs(mod(an+3.14159,6.28318)-3.14159);
    float d=length(q); float e=smoothstep(1.,.95,d)*smoothstep(.10,.17,n+(1.-smoothstep(.1,.35,d))*.2);
    float vein=pow(abs(sin(an*9.)),14.)*.25*d;
    vec3 k=mix(vec3(.045,.085,.022),vec3(.13,.17,.045),b)*(.8+.5*d+vein); k=mix(k,vec3(.23,.15,.05),step(.86,h21(c+77.)));
    k+=vec3(.25,.2,.1)*smoothstep(.86,.97,d)*.5;
    r=mix(r,vec4(k,1.),e);
  }
  return r;
}
void main(){
  vec2 n=uv*2.-1.; vec3 d=normalize(F+R*n.x/K.x+U*n.y/K.y);
  float s=d.y/length(d.xz), az=atan(d.x,d.z), t=d.y<-1e-4?-E.y/d.y:1e9; vec3 p=E+d*t; vec3 c;
  float sd=t<4e2?shore(p.xz):-99.;
  if(t>4e2){ c=envAt(az,s,0.); }
  else if(sd<-.02){ // Weiland en natte oever
    float g=fbm(p.xz*.35,4), f1=fbm(p.xz*vec2(5.,5.),4), f2=vn(p.xz*31.); float nr=exp(-t*.06);
    c=mix(GROUND0,GROUND1,g*.7+(f1-.5)*nr+.2*(f2-.5)*nr); c*=.72+.5*fbm(p.xz*vec2(1.3,1.3)+4.,3); if(SLAB>.5){ vec2 g=p.xz/vec2(.42,.26); g.x+=.5*mod(floor(g.y),2.); vec2 q=abs(fract(g)-.5); float dd=smoothstep(14.,3.,t); c=vec3(.17,.155,.14)*(.7+.6*fbm(p.xz*.8,4))*(1.+.4*(h21(floor(g))-.5)*dd)*(1.-.5*dd*max(smoothstep(.42,.49,q.x),smoothstep(.40,.48,q.y))); } if(PEB>.5){ vec2 g=p.xz*5.; float pb=1.; vec2 bi=vec2(0.); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ vec2 pi=floor(g)+vec2(i,j); float d2=length(g-pi-.5-.6*(vec2(h21(pi),h21(pi+7.))-.5)); if(d2<pb){ pb=d2; bi=pi; } } c=mix(c,vec3(.24,.24,.23)*(.5+.9*h21(bi))*(1.3-1.2*smoothstep(.2,.7,pb)),smoothstep(26.,5.,t)*.85); } c=mix(vec3(.05,.04,.022)*(.6+f1),c,smoothstep(.1,.9,-sd+.5*(f1-.5)+SLAB));
    c*=vec3(.62,.66,.70)*SKYL+SUNC*.55+SUNC*.9*pow(max(dot(d,SUN),0.),4.); c=mix(c,hazeAt(d),1.-exp(-t*.011*HZ));
  } else {
    float wind=mix(.22,1.15,smoothstep(.36,.66,texture(noi,p.xz*vec2(.006,.013)+vec2(T*.0016,0.)).b));
    wind*=(smoothstep(.2,6.,sd)*.75+.25)*WIND*WAVE; float fa; vec2 sl=slopes(p.xz,wind,fa);
    for(int i=0;i<20;i++){ vec4 r=rings[i]; if(r.w<=0.) continue; vec2 q=p.xz-r.xy; float dd=length(q)+1e-3, w=dd-.55*r.z-.05;
      sl+=q/dd*sin(w*17./(.6+.4*r.w))*exp(-w*w*(9./(.5+r.w)))*.34*r.w*exp(-r.z*1.1)/(1.+dd*.35); }
    if(RAIN>.01&&t<34.) sl+=drops(p.xz,T)*.55*smoothstep(34.,6.,t);
    vec3 nn=normalize(vec3(-sl.x,1.,-sl.y)); float cs=max(dot(-d,nn),.02);
    float fr=.02+.98*pow(1.-cs,5.); fr=min(fr,.93)*(1.-.82*pola*smoothstep(.02,.26,cs));
    vec3 rd=reflect(d,nn); rd.y=abs(rd.y)+.002; float rl=length(rd.xz), rs=rd.y/rl;
    float sg=(.010+.022*smoothstep(3.,40.,t))*(.35+wind), lod=.2+1.8*smoothstep(4.,40.,t)*wind;
    vec3 up=vec3(0.,sg,0.); vec3 rf=.42*mirror(p,rd,lod)+.24*mirror(p,rd+up,lod+.4)+.2*mirror(p,rd-up,lod+.4)+.14*mirror(p,rd+2.4*up,lod+.8);
    rf=min(rf,vec3(2.6));
    // Onder water: absorptie en bodem
    vec3 q=refract(d,nn,.752); float depth=bed(p.xz,sd), path=depth/max(-q.y,.2); vec2 b=p.xz+q.xz*path;
    vec3 ab=exp(-path*CLEAR*(1.-.55*pola)); vec3 bot=vec3(0.); if(ab.g>.012){ float g1=fbm(b*3.,4), g2=vn(b*22.); bot=mix(vec3(.075,.058,.034),vec3(.21,.165,.10),g1*.8+g2*.3);
    bot=mix(bot,vec3(.045,.07,.02),max(smoothstep(.52,.7,fbm(b*1.3+5.,4))*(1.-PEB),smoothstep(.1,.5,weed(b))));
    if(PEB>.5){ vec2 pg=b*5.5+.8*vn(b*2.); float pb=1.; for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ vec2 pi=floor(pg)+vec2(i,j); pb=min(pb,length(pg-pi-.5-.95*(vec2(h21(pi),h21(pi+7.))-.5))); } bot=mix(vec3(.20,.21,.19),vec3(.40,.41,.37),fbm(b*1.7,4)*.7+.4*vn(pg*.7))*(1.12-.5*smoothstep(.2,.8,pb))*(.7+.6*fbm(b*.5,3)); }
    float ca=pow(1.-abs(texture(noi,b*.35+T*.03).b-texture(noi,b*.31-T*.026+.5).b),7.); bot*=.62+.38*ca; }
    vec3 body=BODY+BODY*vec3(.6,.4,.25)*nn.x;
    vec3 un=bot*ab+body*(1.-ab);
    un*=FL; c=mix(un,rf,fr);
    // Zonneglinstering op fijne golfjes
    vec2 ds=(texture(noi,p.xz*2.3+vec2(.1,-.3)*T).rg-.5)*.30*wind+(texture(noi,p.xz*5.1-vec2(.2,.2)*T).rg-.5)*.18*wind;
    vec3 gn=normalize(vec3(-sl.x-ds.x,1.,-sl.y-ds.y)); float gl=max(dot(reflect(d,gn),SUN),0.);
    c+=SUNC*DISC*(pow(gl,700.)*5.+pow(gl,60.)*.13)*(.35+.65*fr);
    vec4 pd=pads(p.xz); if(pd.a>0.){ float hl=pow(max(dot(reflect(d,normalize(vec3(sl.x*.3,1.,sl.y*.3))),SUN),0.),18.);
      vec3 k=pd.rgb*(vec3(.75,.7,.62)*SKYL+SUNC*.6)+vec3(.75,.55,.36)*FL*(hl*.6+.10+.32*pow(1.-max(-d.y,0.),6.)); c=mix(c,k,pd.a*.96); }
    c=mix(vec3(.05,.042,.024),c,smoothstep(-.02,.10,sd+.05*(vn(p.xz*7.)-.5)));
    c=mix(c,hazeAt(d)*.8,min(.34*HZ,.86)*smoothstep(12.,60.,t));
    // Nevelslierten die over het water trekken
    if(HZ>1.4&&RAIN<.5){ vec2 m=p.xz*.075+vec2(T*.018,T*.006); float f=fbm(m+.6*vec2(fbm(m*1.7,3),0.),5); c=mix(c,hazeAt(d)*.95,smoothstep(.42,.75,f)*min((HZ-1.)*.22,.6)*smoothstep(5.,22.,t)); }
  }
  if(hdr<.5) c+=SUNC*DISC*pow(max(dot(d,SUN),0.),10.)*.07;
  vec2 v=uv-.5; c*=1.-.55*dot(v,v);
  o=vec4(finish(c)+(h21(gl_FragCoord.xy+fract(T)*91.)-.5)*.022,1.);
}`;

/** Onderwaterbeeld: camera opzij van het kunstaas. */
export const underFs = () => `${HEAD}${COMMON}${UWFOG}${pondGlsl()}
in vec2 uv; out vec4 o; uniform vec3 E,R,U,F; uniform vec2 K; uniform float T; uniform sampler2D noi;
void main(){ vec2 n=uv*2.-1.; vec3 d=normalize(F+R*n.x/K.x+U*n.y/K.y); vec3 fog=uwFog(E.y+d.y*1.6); vec3 c=fog; float dep=bed(E.xz,max(shore(E.xz),.3)), run=dot(E.xz,R.xz);
  if(d.y>0.){ float t=-E.y/max(d.y,1e-4); vec3 p=E+d*t; float w=texture(noi,p.xz*.5+T*.03).b+texture(noi,p.xz*.83-T*.04).b; c=mix(fog,vec3(1.1,.95,.62)*FL*(.35+.9*smoothstep(.75,1.25,w)),exp(-t*.75)); }
  else { float t=(dep+E.y)/max(-d.y,1e-4); vec3 p=E+d*t; float g=fbm(p.xz*5.,5); vec3 b=mix(vec3(.05,.042,.022),vec3(.20,.165,.09),g)*(.7+.6*vn(p.xz*40.))*FL; float ca=pow(1.-abs(texture(noi,p.xz*.4+T*.03).b-texture(noi,p.xz*.35-T*.025).b),8.); c=mix(fog,b*(.6+ca),exp(-t*.6)); }
  // Waterplanten op drie afstanden
  for(int i=2;i>=0;i--){ float D=1.1+.75*float(i); float t=D/max(dot(d,F),.05); vec3 p=E+d*t; float h=p.y+dep; float zone=smoothstep(.1,.5,weed(p.xz)), al=dot(p.xz,R.xz);
    if(zone<=0.||h<0.) continue; for(int k=0;k<2;k++){ float q=al*11.+float(i)*3.7+float(k)*.47; q+=.35*sin(h*2.6+T*.8+float(i)*2.)*h; float id=floor(q); float H=(.55+.85*h21(vec2(id,float(i*2+k))))*zone; float wv=.5+.28*sin(h*17.+id*5.); 
      float a=smoothstep(.20,.13,abs(fract(q)-wv))*smoothstep(H,H-.06,h); vec3 g=mix(vec3(.045,.085,.02),vec3(.20,.23,.06),h21(vec2(id,9.)))*(.45+.75*h/1.4)*FL; c=mix(c,mix(fog,g,exp(-t*.42)),a); } }
  float sh=0.; for(int i=0;i<3;i++){ float a=uv.x*(2.4+float(i))+uv.y*.8+run*.25*float(i+1); sh+=vn(vec2(a*2.3+T*.12,float(i)*5.)); } c+=vec3(.30,.27,.13)*FL*DISC*pow(sh/3.,3.)*smoothstep(.1,1.,uv.y);
  vec2 s=vec2(uv.x*1.35+run*.9,uv.y+E.y*.5)*17.+vec2(T*.12,-T*.05); vec2 f=fract(s)-.5; float r=h21(floor(s)); c+=vec3(.5,.48,.3)*FL*smoothstep(.02+.07*fract(r*31.),.0,length(f-.9*(vec2(fract(r*13.),fract(r*7.))-.5)))*step(.8,r)*.28;
  vec2 v=uv-.5; c*=1.-.9*dot(v,v); o=vec4(finish(c*1.35),1.); }`;

export const SKY_FS = `${HEAD}${COMMON}${ENVMAP}
in vec2 uv; out vec4 o; uniform float T; uniform vec3 R,U,F; uniform vec2 K; uniform sampler2D env;
void main(){ vec2 n=uv*2.-1.; vec3 d=normalize(F+R*n.x/K.x+U*n.y/K.y); o=vec4(skyAt(env,atan(d.x,d.z),abs(d.y)/length(d.xz),1.,T),1.); }`;

/** Toonbank van de hengelsportzaak: gelakt hout, houten wand, warm lamplicht. */
export const BENCH_FS = `${HEAD}${COMMON}
in vec2 uv; out vec4 o; uniform vec3 E,R,U,F; uniform vec2 K; uniform float T; uniform vec3 blob;
vec3 wood(vec2 p,float w,vec3 a,vec3 b){ float k=floor(p.y/w), f=fract(p.y/w), h=h21(vec2(k,3.)); vec2 q=vec2(p.x*1.1+h*40.,p.y*9.+h*17.); float g=fbm(vec2(q.x,q.y*2.4)+.8*fbm(q*.6,3),5), r=.5+.5*sin((q.y*1.3+2.2*fbm(q*vec2(.5,.35),4))*9.); vec3 c=mix(a,b,g*.75+r*.22)*(.78+.4*h); return c*mix(.25,1.,smoothstep(0.,.022,min(f,1.-f))); }
void main(){ vec2 n=uv*2.-1.; vec3 d=normalize(F+R*n.x/K.x+U*n.y/K.y); vec3 c; float t=d.y<0.?-E.y/d.y:1e9; vec3 p=E+d*t;
  if(p.z<-1.25||t>1e8){ t=(-1.25-E.z)/d.z; p=E+d*t; c=wood(vec2(p.y,p.x+7.),.21,vec3(.010,.022,.016),vec3(.028,.052,.037)); vec2 l=p.xy-vec2(0.,.62); c*=.45+2.3*exp(-dot(l,l)*1.1); c+=vec3(.5,.32,.13)*exp(-dot(l,l)*2.2)*.10; c*=.45+.55*smoothstep(0.,.16,p.y); }
  else { c=wood(p.xz+vec2(3.,5.),.26,vec3(.115,.046,.014),vec3(.36,.175,.062)); vec2 l=p.xz-vec2(0.,.05); c*=.42+1.5*exp(-dot(l,l)*.75); vec3 r=reflect(d,vec3(0.,1.,0.)); c+=vec3(1.,.72,.42)*pow(max(dot(r,normalize(vec3(0.,.55,-1.))),0.),26.)*.20;
    vec2 s=(p.xz-vec2(0.,.0))/max(blob.xy,vec2(.01)); c*=1.-blob.z*exp(-dot(s,s)*1.6); }
  vec2 v=uv-vec2(.5,.62); c*=1.-.9*dot(v,v); o=vec4(finish(c*1.15)+(h21(gl_FragCoord.xy)-.5)*.014,1.); }`;

/** Onthaakmat van bovenaf: nat zeil met een meetlat op ware grootte, in het gras of op planken. */
export const MAT_FS = `${HEAD}${COMMON}
in vec2 uv; out vec4 o; uniform vec3 E,R,U,F; uniform vec2 K; uniform float T,surf; uniform vec3 fish; uniform vec2 matSize; uniform float ups[20],lows[20]; uniform sampler2D nums;
float seg(vec2 p,vec2 a,vec2 b,out float k){ vec2 q=b-a; k=clamp(dot(p-a,q)/dot(q,q),0.,1.); return length(p-a-q*k); }
vec3 grassy(vec2 p,float px){ vec3 c=vec3(.012,.018,.006)*(.6+.8*fbm(p*9.,3)); for(int l=0;l<5;l++){ float fl=float(l)*.75, g=.017+.004*fl; vec2 q=p/g+fl*17.3, b=floor(q); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 id=b+vec2(i,j); float h=h21(id+fl*31.), an=6.283*h21(id+fl*7.+3.), k; vec2 m=id+vec2(h21(id+1.7),h21(id+5.1)), dir=vec2(cos(an),sin(an))*(.85+.65*h); dir+=.35*vec2(sin(T*.8+id.x),0.)*WIND*.25; float d=seg(q,m-dir,m+dir,k), wd=(.075+.06*h21(id+21.))*(1.-.85*k)+.010, e=smoothstep(wd+px/g,wd-px/g*.3,d); vec3 gc=mix(vec3(.036,.066,.014),vec3(.120,.160,.045),h21(id+9.))*mix(.28,1.,fl/3.)*(.65+.6*k); gc=mix(gc,vec3(.24,.19,.085),step(.90,h21(id+13.))); gc*=1.+.5*smoothstep(wd*.35,0.,d); c=mix(c,gc,e); } } return c; }
vec3 plank(vec2 p){ float w=.13,k=floor(p.x/w),f=fract(p.x/w),h=h21(vec2(k,3.)); vec2 q=vec2(p.y*1.4+h*40.,p.x*26.+h*17.); float g=fbm(vec2(q.x,q.y)+.8*fbm(q*.6,3),5), r=.5+.5*sin((q.y*1.1+2.2*fbm(q*vec2(.5,.35),4))*7.); vec3 c=mix(vec3(.060,.052,.042),vec3(.225,.200,.165),g*.8+r*.2)*(.72+.5*h); return c*mix(.10,1.,smoothstep(0.,.045,min(f,1.-f))); }
void main(){ vec2 n2=uv*2.-1.; vec3 d=normalize(F+R*n2.x/K.x+U*n2.y/K.y); float t=-E.y/d.y; vec3 w=E+d*t; vec2 p=w.xz; float px=length(fwidth(p)); vec3 v=-d, n=vec3(0.,1.,0.), key=normalize(vec3(-.42,.78,-.46)); vec3 c; float wet=0.;
  vec2 q=abs(p-vec2(0.,fish.z))-matSize+.035; float sd=length(max(q,0.))+min(max(q.x,q.y),0.)-.035;
  if(sd>0.){ c=surf<.5?grassy(p,px):plank(p); c*=mix(.32,1.,smoothstep(0.,.05,sd)); c=c*(SKYL*vec3(.55,.60,.66)+SUNC*.9); if(surf>.5) wet=.25; }
  else { // zeildoek met geweven structuur en een dikke, zachte rand
    float rim=smoothstep(-.030,-.012,sd), bend=(sd+.016)/.016; vec2 od=normalize(sign(p-vec2(0.,fish.z))*max(q+.035,1e-4)); if(sd>-.034) n=normalize(vec3(od.x*bend*.8,1.,od.y*bend*.8)*vec3(rim,1.,rim));
    vec2 we=p*620.; float det=smoothstep(.9,.25,length(fwidth(we))), th=sin(we.x)*sin(we.y); n=normalize(n+vec3(cos(we.x)*sin(we.y),0.,sin(we.x)*cos(we.y))*.10*det); vec2 wr=vec2(fbm(p*7.+3.,4),fbm(p*7.+11.,4))-.47; n=normalize(n+vec3(wr.x,0.,wr.y)*.22);
    c=mix(vec3(.020,.042,.034),vec3(.030,.058,.046),fbm(p*13.,4))*(1.+.16*th*det); c=mix(c,vec3(.016,.020,.019),rim); wet=1.;
    // Meetlat: streepje per centimeter, vanaf de snuit
    float cmx=(p.x+fish.x*.5)*100., zz=p.y-(fish.z-matSize.y+.034+.020), band=smoothstep(.0205,.0195,abs(zz))*step(-1.6,cmx)*smoothstep(-.036,-.038,sd+max(0.,0.)); vec3 bc=vec3(.60,.57,.44)*(.9+.12*th*det); float fw=max(fwidth(cmx),.001);
    float ten=abs(cmx-10.*floor(cmx/10.+.5)), five=abs(cmx-5.*floor(cmx/5.+.5)), one=abs(cmx-floor(cmx+.5)); float hh=(zz+.0195)*-1.+.039; float ink=0.; if(cmx>-.12){ ink=max(ink,smoothstep(.055+fw,.055,one)*step(.029,zz+.0195)*smoothstep(.9,.35,fw)); ink=max(ink,smoothstep(.07+fw,.07,five)*step(.0245,zz+.0195)); ink=max(ink,smoothstep(.09+fw,.09,ten)*step(.018,zz+.0195)); }
    float N=floor(cmx/10.+.5); if(N>.5&&N<14.5){ vec2 g=vec2((cmx-N*10.)/2.6+.5,(zz+.0185)/.0205); if(g.x>0.&&g.x<1.&&g.y>0.&&g.y<1.) ink=max(ink,texture(nums,vec2((mod(N-1.,7.)+g.x)/7.,(floor((N-1.)/7.)+1.-g.y)/2.)).r); }
    bc=mix(bc,vec3(.03),ink*.92); c=mix(c,bc,band);
    // Druppels die op het zeil blijven staan
    for(int l=0;l<2;l++){ float g=l==0?.017:.0075; vec2 a=p/g+float(l)*9.,id=floor(a),f=fract(a)-.5-.5*(vec2(h21(id),h21(id+4.))-.5); f+=.05*sin(atan(f.y,f.x)*2.+h21(id)*6.)*f; float k9=h21(id+8.), r=(.05+.18*k9*k9)*step(l==0?.80:.66,h21(id+15.+float(l))), e=length(f); if(e<r){ n=normalize(vec3(f.x,sqrt(max(r*r-e*e,0.))*1.6+.04,f.y)); c*=.80; wet=1.7; } else c*=1.-.30*smoothstep(r*1.5,r,e)*step(.01,r); }
    c=c*(SKYL*vec3(.55,.60,.66)*(.4+.75*n.y)+vec3(1.02,.96,.88)*mix(SKYL,vec3(1.),.5)*max(dot(n,key),0.)*.75+SUNC*max(dot(n,SUN),0.)*1.1);
  }
  vec3 r=reflect(d,n); float fr=.03+.5*pow(1.-max(dot(n,v),0.),4.); c+=wet*(SKYL*vec3(.62,.68,.72)*fr*(.6+.8*fbm(p*4.+2.,3))+vec3(1.,.96,.9)*mix(SKYL,vec3(1.),.4)*(pow(max(dot(r,key),0.),220.)*1.1+pow(max(dot(r,key),0.),14.)*.035)+SUNC*pow(max(dot(r,SUN),0.),60.)*.25);
  // Schaduw van de vis: donker en scherp waar hij ligt, zachter opzij
  { vec2 sh=p-vec2(.0,.0); float a=0.; for(int i=0;i<3;i++){ float fi=float(i), h=fish.x*(.012+.040*fi); vec2 s=sh-vec2(.42,.46)*h*1.2; float u=clamp((s.x/fish.x+.5)*19.,0.,18.999); int k=int(u); float up=mix(ups[k],ups[min(k+1,19)],fract(u))*fish.x, lo=mix(lows[k],lows[min(k+1,19)],fract(u))*fish.x, dx=max(abs(s.x)-fish.x*.5,0.); float dd=max(max(s.y-up,lo-s.y),0.)+dx, sf=fish.x*(.010+.045*fi); a+=(1.-smoothstep(0.,sf,dd))*(i==0?.50:.27)*mix(1.,.45,smoothstep(.34,.40,s.x/fish.x)); } c*=1.-min(a,.86); }
  float vg=dot(uv-vec2(.5,.62),uv-vec2(.5,.62)); c*=1.-.85*vg; o=vec4(finish(c),1.); }`;

const CAM = `uniform vec3 E,R,U,F; uniform vec2 K; uniform float T,mir;
vec4 proj(vec3 p){ if(mir>.5) p.y=-p.y; vec3 q=p-E; float w=dot(q,F); return vec4(dot(q,R)*K.x,dot(q,U)*K.y,(w*400.06-48.)/399.94,w); }
`;

/** Riet: één stilstaand net dat in de vertexshader meebeweegt. */
export const REED_VS = `${HEAD}${LIGHT}${CAM}
layout(location=0) in vec3 a; layout(location=1) in vec4 b; out vec4 k; out vec3 w; out vec3 nn; uniform vec4 at; uniform float bake;
void main(){ vec3 p=a; if(bake>.5){ k=b; w=vec3(0.,a.y,0.); nn=vec3(0.,.5,.8); gl_Position=vec4(a.x/1.5,(a.y+.15)/3.*2.-1.,a.z*.1,1.); return; } float h=max(p.y,0.); float ph=b.w*6.28;
  float g=(sin(T*.9+p.x*.6+ph*.3)*.6+sin(T*2.1+ph)*.25)*(.25+.75*WIND); p.x+=g*.022*h*h; p.z+=g*.012*h*h; p.x+=b.z*.012*sin(T*3.7+ph*3.)*h;
  p.xz=mat2(at.w,-at.z,at.z,at.w)*p.xz+at.xy; k=b; w=p; nn=normalize(vec3(cos(ph),.35,sin(ph))); gl_Position=proj(p); }`;
export const REED_FS = `${HEAD}${COMMON}
in vec4 k; in vec3 w; in vec3 nn; uniform vec3 E; uniform float bake; out vec4 o;
void main(){ vec3 v=normalize(w-E); float back=pow(max(dot(v,SUN),0.),6.), t=k.x, side=abs(k.y);
  vec3 leaf=mix(vec3(.040,.062,.020),vec3(.095,.115,.036),smoothstep(0.,1.6,w.y)); leaf=mix(leaf,vec3(.23,.17,.075),smoothstep(.72,1.,k.w)*.75);
  vec3 col=t<.5?mix(vec3(.13,.11,.045),vec3(.22,.18,.075),k.w):t<1.5?leaf:vec3(.23,.155,.095);
  float str=.82+.3*h21(vec2(floor(k.y*7.),k.w*90.)); col*=str*(1.-.35*smoothstep(.12,0.,side)*step(.5,t)*step(t,1.5));
  float dif=.32+.5*abs(dot(nn,SUN)); vec3 c=col*(vec3(.62,.66,.70)*SKYL*(.35+.4*smoothstep(-.1,1.6,w.y))+SUNC*dif);
  c+=col*SUNC*back*(t>1.5?2.6:t>.5?1.5:.7)*(.4+.6*(1.-side*.5)); c*=mix(.42,1.,smoothstep(-.1,.9,w.y));
  if(t>2.5){ vec3 g=mix(vec3(.085,.092,.028),mix(vec3(.15,.165,.045),vec3(.24,.20,.09),step(.86,k.w)),k.z)*(.75+.5*k.w); c=g*(vec3(.62,.66,.70)*SKYL*(.65+.4*k.z)+SUNC*(.42+.45*dif)+SUNC*back*k.z*1.6); }
  if(bake>.5) c=col*mix(.42,1.,smoothstep(-.1,.9,w.y))*2.;
  o=vec4(bake>.5?sqrt(clamp(c,0.,1.)):show_(c),1.); }`;

/** Kleur en licht van blad en schors, gelijk voor 3D-bomen en platen. */
const FOLIAGE = `
vec3 leafOf(float k){ return k<1.5?vec3(.072,.092,.026):k<2.5?vec3(.050,.082,.030):k<3.5?vec3(.092,.112,.034):k<5.5?vec3(.105,.125,.062):k<6.5?vec3(.118,.124,.032):k<7.5?vec3(.070,.098,.032):k<8.5?vec3(.044,.074,.038):vec3(.030,.058,.034); }
vec3 foliage(vec3 n,vec3 v,float b,float k,float vary){
  float ny=.5+.5*n.y, dif=max(dot(n,SUN),0.), thru=pow(max(dot(v,SUN),0.),3.);
  if(b<.25){ float t=b*4.; vec3 k0=mix(vec3(.030,.024,.017),k>5.5&&k<6.5?vec3(.62,.60,.55):vec3(.21,.175,.13),t); return k0*(SKYL*vec3(.60,.66,.74)*(.25+.55*ny)+SUNC*dif*1.3); }
  float sh=(b-.25)/.75; vec3 c=leafOf(k)*(.52+.72*vary); c=mix(c,c*vec3(1.5,1.12,.55),smoothstep(.78,1.,vary)*.55);
  float open=sh*sh; vec3 l=SKYL*vec3(.60,.67,.76)*(.09+.98*open*(.30+.70*ny))+SUNC*(dif*.85+.18)*open*2.3;
  return c*l+c*vec3(1.35,1.2,.5)*SUNC*thru*open*2.6+SKYL*vec3(.55,.62,.7)*pow(ny,3.)*open*.012;
}`;
/** Bladtakje als bron voor alle bladplukken. */
export const SPRIG_VS = `${HEAD}
layout(location=0) in vec2 a; layout(location=1) in vec3 c; out vec3 k; void main(){ k=c; gl_Position=vec4(a-1.,0.,1.); }`;
export const SPRIG_FS = `${HEAD}
in vec3 k; out vec4 o; void main(){ o=vec4(k,1.); }`;
/** Verkleint een dubbel zo groot getekende kaart. */
export const COPY_FS = `${HEAD}
in vec2 uv; out vec4 o; uniform sampler2D src; void main(){ o=texture(src,uv); }`;
export const TREE_VS = `${HEAD}${LIGHT}${CAM}
layout(location=0) in vec3 a; layout(location=1) in vec3 n; layout(location=2) in vec2 t; layout(location=3) in vec4 m; uniform vec4 at; uniform vec2 turn; uniform float bake; out vec2 q; out vec3 w,nn; out vec4 k;
void main(){ q=t; k=m; if(bake>.5){ nn=n; w=a; gl_Position=vec4(a.x/6.,(a.y+.1)/6.-1.,a.z*.08,1.); return; }
  vec3 p=a; float s=m.x*(.012+.004*a.y)*(.25+.75*WIND); p+=s*vec3(sin(T*1.7+m.w*6.3+a.y),.4*sin(T*2.6+m.w*9.),cos(T*1.3+m.w*5.))+vec3(.0022,0.,.0012)*a.y*a.y*(sin(T*.55+at.x)+.4*sin(T*1.3+at.z));
  p=vec3(turn.x*p.x+turn.y*p.z,p.y,turn.x*p.z-turn.y*p.x)*at.w; nn=vec3(turn.x*n.x+turn.y*n.z,n.y,turn.x*n.z-turn.y*n.x); w=at.xyz+p; gl_Position=proj(w); }`;
export const TREE_FS = `${HEAD}${COMMON}${FOLIAGE}
in vec2 q; in vec3 w,nn; in vec4 k; uniform vec3 E; uniform sampler2D sprig; uniform float bake,kind; out vec4 o;
void main(){ float al=1.,b,vary=.5; vec3 v=normalize(w-E); if(bake>.5) v=vec3(0.,0.,1.); vec3 n=normalize(nn);
  if(k.x>.5){ vec4 s=texture(sprig,q); vec2 g=q*1024.; float lod=log2(max(max(length(dFdx(g)),length(dFdy(g))),1.)); al=clamp((s.a*(1.+lod*.32)-.45)/max(fwidth(s.a),.08)+.5,0.,1.); if(al<.15||((hdr>.5||bake>.5)&&al<.5)) discard;
    vec3 c=s.rgb/max(s.a,.2); vary=c.r*k.z; if(dot(n,v)>.25) n=normalize(n-v*.9*dot(n,v)); n=normalize(n+vec3(0.,(c.g-.6)*.5,0.)); b=c.b>.5?.08:.25+.75*clamp(k.y*(.55+.55*c.r)*(.75+.35*c.g),0.,1.); }
  else { float r=k.y>.9?fbm(vec2(q.x*9.,q.y*26.),4):1.-abs(2.*fbm(vec2(q.x*22.+.6*vn(q*vec2(6.,3.)),q.y*2.6),5)-1.), br=k.y>.9?mix(1.,.08,smoothstep(.56,.68,r)):(.25+k.y)*1.15*smoothstep(.45,1.,r)+.05+.12*fbm(q*vec2(60.,30.),3); b=.249*clamp(br,0.,1.); if(k.y<=.9) n=normalize(n+vec3(dFdx(r),0.,dFdy(r))*2.+vec3(vn(q*vec2(40.,14.))-.5,0.,vn(q*vec2(38.,12.)+7.)-.5)*.7); }
  if(bake>.5){ o=vec4(n.x*.5+.5,n.y*.5+.5,b,1.); return; }
  float d=length(w-E); vec3 c=foliage(n,v,b,kind,vary); c*=mix(.55,1.,smoothstep(0.,.8,w.y));
  c=mix(c,hazeAt(v),1.-exp(-d*.0062*HZ)); o=vec4(show_(c),hdr>.5?1.:al); }`;

/** Bomen en rietkragen als platen die naar je toe draaien. */
export const BILL_VS = `${HEAD}${LIGHT}${CAM}
layout(location=0) in vec3 a; layout(location=1) in vec2 c; layout(location=2) in vec4 m; out vec2 q; out vec3 w,rt; flat out float kind,sp; out float hh;
void main(){ vec3 f=vec3(a.x-E.x,0.,a.z-E.z); f/=max(length(f),.01); rt=vec3(f.z,0.,-f.x); float sw=m.z>.5?.05*c.y*c.y*sin(T*.9+a.x*.7+a.z):0.;
  vec3 p=a+rt*(c.x*m.x+sw)+vec3(0.,c.y*m.y,0.); hh=c.y*m.y; w=p; kind=m.z;
  float v=abs(m.w); vec2 t=vec2((m.w<0.?-c.x:c.x)+.5,c.y); q=m.z>.5?vec2((mod(v-1.,2.)+clamp(t.x,.004,.996))*.5,t.y):(vec2(mod(v-1.,4.),floor((v-1.)/4.))+clamp(t,.004,.996))*vec2(.25,1./3.); sp=m.w; gl_Position=proj(p); }`;
export const BILL_FS = `${HEAD}${COMMON}${FOLIAGE}
in vec2 q; in vec3 w,rt; flat in float kind,sp; in float hh; uniform vec3 E; uniform sampler2D trees,reed; out vec4 o;
void main(){ vec3 v=w-E; float d=length(v); v/=d; bool rd=kind>.5; vec4 t=rd?texture(reed,q):texture(trees,q);
  vec2 g=(rd?vec2(2048.,1024.):vec2(4096.,3072.))*q; float px=max(length(dFdx(g)),length(dFdy(g))), lod=log2(max(px,1.)), al=t.a*(1.+lod*.28);
  al=clamp((al-.42)/max(fwidth(al),.05)+.5,0.,1.); if(al<.12||(hdr>.5&&al<.5)) discard;
  float bk=pow(max(dot(v,SUN),0.),5.); vec3 c;
  if(rd){ vec3 k=t.rgb*t.rgb*.5/max(t.a,.2); c=k*(vec3(.62,.66,.70)*SKYL*(.55+.35*smoothstep(0.,1.8,hh))+SUNC*(.55+.5*max(dot(-v,SUN),0.))+SUNC*bk*2.2); }
  else { vec3 g=t.rgb/max(t.a,.25); vec2 n=g.rg*2.-1.; if(sp<0.) n.x=-n.x; float nl=dot(n,n); vec3 nn=normalize(rt*n.x+vec3(0.,n.y,0.)-vec3(v.x,0.,v.z)*sqrt(max(.04,1.-min(nl,1.))));
    c=foliage(nn,v,g.b,abs(sp)-1.,fract(g.b*7.3+sp*.37)); c*=mix(.55,1.,smoothstep(0.,.8,hh)); }
  c=mix(c,hazeAt(v),clamp(1.-exp(-d*.0062*HZ)+min(.22*HZ,.6)*exp(-hh*.45/sqrt(max(HZ,1.)))*smoothstep(12.,55.,d),0.,.97));
  o=vec4(show_(c),hdr>.5?1.:al); }`;

/** Buis met verlopende dikte langs een kromme: hengel, ogen, lijn. */
export const TUBE_VS = `${HEAD}${CAM}
layout(location=0) in vec3 a; layout(location=1) in vec3 n; layout(location=2) in vec2 m; out vec3 nn,w; out vec2 q;
void main(){ nn=n; w=a; q=m; gl_Position=proj(a); }`;
export const TUBE_FS = `${HEAD}${COMMON}
in vec3 nn,w; in vec2 q; uniform vec3 E; uniform float stok; out vec4 o;
void main(){ vec3 n=normalize(nn),v=normalize(E-w); vec3 c; float t=q.x;
  float sp=pow(max(dot(n,normalize(v+SUN)),0.),90.), rim=pow(1.-max(dot(n,v),0.),4.), sky=.5+.5*n.y;
  if(stok>.5){ // bamboe: knopen op steeds kleinere afstand, gelakt
    float g=pow(t,.86)*19.,f=fract(g),kn=smoothstep(.055,.0,min(f,1.-f)); float fib=vn(vec2(atan(n.x,n.y)*9.,t*70.))*.6+vn(vec2(atan(n.x,n.y)*26.,t*240.))*.4;
    vec3 b=mix(vec3(.50,.29,.095),vec3(.72,.47,.18),fib)*(.8+.4*h21(vec2(floor(g),3.)))*(1.-.62*kn); b=mix(b,vec3(.13,.05,.018),smoothstep(.09,.055,t)); if(abs(t-.345)<.011||abs(t-.665)<.008) b=vec3(.42,.30,.12);
    if(stok>1.5){ float s7=t*7.,j=fract(s7); float a=atan(n.x,n.y); b=mix(vec3(.013,.014,.017),vec3(.026,.028,.033),step(0.,sin(t*520.+a*6.)*sin(t*520.-a*6.))); if(t<.085) b=vec3(.017)*(.7+.6*step(.5,fract(t*190.))); if(t>.1){ b=mix(b,vec3(.34,.022,.012),step(.93,j)); b=mix(b,vec3(.62,.42,.13),step(.915,j)*step(j,.93)); } c=b*(SKYL*vec3(.7,.75,.8)*sky+SUNC*max(dot(n,SUN),0.))+SUNC*sp*1.9+SKYL*vec3(.45,.47,.5)*rim*.55; } else
    c=b*(SKYL*vec3(.46,.49,.53)*sky+SUNC*max(dot(n,SUN),0.)*.9+.08*SKYL)+SUNC*sp*1.1+SKYL*vec3(.45,.46,.46)*rim*.35; }
  else if(q.y<.5){ vec3 b=vec3(.014,.015,.017); float weave=.75+.5*step(.5,fract(t*160.)); 
    if(t<.18||(t>.262&&t<.285)){ float g=fbm(vec2(t*420.,atan(n.x,n.y)*5.),4); b=mix(vec3(.30,.19,.10),vec3(.52,.36,.21),g); b*=step(.012,abs(t-.28)) ; c=b*(SKYL*vec3(.4,.43,.46)*sky+SUNC*max(dot(n,SUN),0.)*.8); }
    else if(t>.18&&t<.262){ c=vec3(.016)*(SKYL*vec3(.7,.75,.8)*sky+SUNC*max(dot(n,SUN),0.))+SUNC*sp*.9+SKYL*vec3(.45,.47,.48)*rim*.35; }
    else { float wrap=max(step(abs(t-.33),.008),step(abs(fract(t*7.2)-.5),.02)); b=mix(b*weave,vec3(.16,.035,.012),wrap); c=b*(SKYL*vec3(.7,.75,.8)*sky+SUNC*max(dot(n,SUN),0.))+SUNC*sp*1.7+SKYL*vec3(.45,.47,.48)*rim*.5; } }
  else c=SKYL*vec3(.20,.20,.21)*sky+SUNC*sp*3.+SKYL*.5*rim*.4;
  o=vec4(finish(c),1.); }`;

export const LINE_VS = `${HEAD}${CAM}
layout(location=0) in vec3 a; layout(location=1) in vec3 b; layout(location=2) in vec2 m; uniform vec2 px; out vec3 w; out float s,sf;
void main(){ vec4 p=proj(a),q=proj(b); vec2 d=normalize((q.xy/max(q.w,.05)-p.xy/max(p.w,.05))/px+1e-5); w=a; s=m.x; sf=m.y; p.xy+=vec2(-d.y,d.x)*px*m.x*1.25*p.w; gl_Position=p; }`;
export const LINE_FS = `${HEAD}${COMMON}
in vec3 w; in float s,sf; uniform vec3 E; uniform float strain; out vec4 o;
void main(){ float al=(1.-smoothstep(.35,1.,abs(s)))*mix(.5,.34,smoothstep(3.,25.,w.z)); vec3 v=normalize(w-E);
  vec3 c=vec3(.75,.74,.66)*mix(FL,vec3(1.),.35)+SUNC*pow(max(dot(v,SUN),0.),8.)*2.; c=mix(c,vec3(1.3,.35,.1),smoothstep(.6,.95,strain)); if(w.y<0.) al*=exp(w.y*5.)*.5; o=vec4(finish(c),al); }`;

/** Kunstaas en molen: metaal spiegelt het panorama. */
export const PROP_VS = `${HEAD}${CAM}
layout(location=0) in vec3 a; layout(location=1) in vec3 n; layout(location=2) in vec3 c; layout(location=3) in vec2 m;
uniform vec3 P,X,Y,Z; uniform vec4 S; uniform vec4 G; uniform vec3 Q; out vec3 nn,w,col,lp; out float mt;
float swim(float i){ return G.y*.0038*i*(.55+.45*i)*sin(G.x-i*1.25); } // uitwijking van scharnier i
vec2 rot(vec2 v,float t){ float s=sin(t),k=cos(t); return vec2(k*v.x-s*v.y,s*v.x+k*v.y); }
void main(){ vec3 p=a,k=n; int pt=int(m.y+.5); lp=a;
  if(pt==5){ float s=max(0.,(.057-a.z)/.031), i=floor(s), x0=swim(i), x1=swim(i+1.); p.x+=mix(x0,x1,s-i); k.z+=k.x*(x1-x0)/.031; } // stijve delen tussen de scharnieren
  if(pt==1){ p.y-=Q.x; p.xy=rot(p.xy,G.x); k.xy=rot(k.xy,G.x); p.y+=Q.x; }
  if(pt==2){ float t=max(0.,.03-p.z); p.x+=G.y*t*t*2.6*sin(G.x-t*18.); }
  if(pt==3){ p.y-=Q.x; p.z-=Q.y; p.yz=rot(p.yz,G.y); k.yz=rot(k.yz,G.y); p.y+=Q.x; p.z+=Q.y; }
  if(pt==4){ p.y-=Q.x; p.xy=rot(p.xy,G.z); k.xy=rot(k.xy,G.z); p.y+=Q.x; p.z+=G.w; }
  vec3 g=P+S.x*(X*p.x+Y*p.y+Z*p.z); if(S.y>.5&&S.y<1.5) g.y=min(g.y,0.)*.75+max(g.y,0.); w=g; nn=X*k.x+Y*k.y+Z*k.z; col=c; mt=m.x; gl_Position=proj(g); }`;
export const PROP_FS = `${HEAD}${COMMON}${UWFOG}${ENVMAP}
in vec3 nn,w,col,lp; in float mt; uniform vec3 E; uniform vec4 S; uniform sampler2D env; out vec4 o; // S.w = nevel
vec4 scales(vec2 p){ float best=1e3; vec2 bq=vec2(0.),bi=vec2(0.); vec2 b=floor(vec2(p.x,p.y*2.)); for(int j=-1;j<=2;j++) for(int i=-2;i<=1;i++){ float r=b.y+float(j); vec2 c=vec2(b.x+float(i)+.5*mod(r,2.)+.12*(h21(vec2(b.x+float(i),r))-.5),r*.5+.06*(h21(vec2(r,b.x+float(i)))-.5)), d=p-c; if(length(d*vec2(.92,1.12))<.72&&c.x<best){ best=c.x; bq=d; bi=vec2(b.x+float(i),r); } } return vec4(bq,bi); }
vec3 sky(vec3 d,float l){ float s=d.y/max(length(d.xz),.05); vec3 q=textureLod(env,envUv(atan(d.x,abs(d.z)+.05),abs(s)),l).rgb; q*=q*4.; return d.y<0.?q*vec3(.24,.25,.2):q*(d.z<0.?.75:1.); }
void main(){ vec3 n=normalize(nn),v=normalize(E-w); float nd=dot(n,v); if(nd<0.) n=nd<-.3&&(mt<7.5||mt>8.5)?-n:normalize(n-v*nd*1.04); /* rand van een rond vlak: niet omklappen */ vec3 base=col; float shine=1.;
  float hz=.0062, foil=0., glit=0.; vec3 coat=n; bool metal=mt>.75&&mt<1.5, rub=mt>1.5&&mt<2.5;
  if(mt>8.5){ float k=fract(mt)/.9; int q=int(mt); shine=1.7;
    if(q==9){ vec2 p=vec2(-lp.z,lp.y)/.0023; float det=smoothstep(.85,.25,length(fwidth(p))); vec4 s=scales(p); float R=length(s.xy*vec2(.92,1.12))/.72, rim=smoothstep(.66,1.,R)*det, h=h21(s.zw+.5); base*=(1.-.42*rim*step(.02,k))*(1.+(h-.5)*.22*det); foil=k*mix(1.,(.45+1.1*h)*(1.-.6*rim),det); n=normalize(n+(normalize(vec3(1.,1.,1.)*(vec3(h,h21(s.zw+3.),h21(s.zw+7.))-.5)+1e-4)*.16+vec3(0.,s.y*.22,-s.x*.22))*det*min(1.,k*4.)); }
    else if(q==10){ vec2 p=vec2(lp.z,lp.y+lp.x*.6)/.00095; float det=smoothstep(1.3,.4,length(fwidth(p))); vec2 id=floor(p); float h=h21(id); glit=step(.80,h)*smoothstep(.42,.25,length(fract(p)-.5+.2*(vec2(h21(id+3.),h21(id+5.))-.5)))*det*k*pow(.5+.5*sin(h*90.+dot(n,vec3(31.,47.,23.))+v.x*40.),3.); base*=.9+.25*fbm(vec2(lp.z,lp.y)*260.,3); shine=1.1; }
    else if(q==11){ vec2 p=lp.xz/.0027; vec2 id=floor(p),bd=vec2(0.); float b=9.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 c=id+vec2(i,j), d=p-c-.5-.55*(vec2(h21(c),h21(c+7.))-.5); float l=dot(d,d); if(l<b){ b=l; bd=d; } } n=normalize(n+vec3(bd.x,0.,bd.y)*.62*k*smoothstep(1.2,.4,length(fwidth(p)))); metal=true; }
    else shine=2.4; }
  else if(mt>7.5){ hz=.0012; float k=fbm(w.xz*.075+w.y*.05,5), k2=fbm(w.xz*.34+w.y*.28,4); n=normalize(n+vec3(k-.5,0.,k2-.5)*.7); float sn=smoothstep(.35,.62,col.b*1.6-.35+.55*(k2-.5)+1.5*(normalize(nn).y-.76)); vec3 rk=mix(vec3(.085,.088,.095),vec3(.25,.24,.225),k)*(.7+.6*k2), wd=vec3(.026,.042,.022)*(.55+1.*k2); base=mix(mix(wd,rk,smoothstep(.12,.34,col.g+.25*(k-.5))),vec3(.88,.93,1.),sn*step(.3,col.b)); shine=0.; }
  else if(mt>2.5){ vec2 tn=vec2(-n.z,n.x); float tl=length(tn), u=tl>.3?dot(w.xz,tn/tl):w.x+w.z, y=tl>.3?w.y:w.z-w.x; float px=length(fwidth(w));
    if(mt<3.5){ vec2 g=vec2(u/.23,y/.078); g.x+=.5*mod(floor(g.y),2.); vec2 id=floor(g), f=abs(fract(g)-.5); float d=smoothstep(.10,.03,px), jt=max(smoothstep(.43,.49,f.x),smoothstep(.34,.46,f.y)); base*=1.+(h21(id)-.5)*.55*d; base=mix(base,vec3(.30,.28,.25)*(.5+.5*L_sunc.w),jt*.55*d); base*=.72+.55*fbm(vec2(u*.45,y*.6),4); base*=.55+.45*smoothstep(-.1,1.5,w.y+.6*vn(vec2(u*2.,3.))); shine=.12; }
    else if(mt<4.5){ shine=2.6; }
    else if(mt<5.5){ vec2 g=vec2(u/.24,w.y/.17); float d=smoothstep(.12,.04,px); base*=1.+d*(.35*(abs(fract(g.x)-.5)*2.-.5)-.45*smoothstep(.75,1.,fract(g.y)))+.35*(h21(floor(g))-.5)*d; base*=.7+.6*fbm(vec2(u*.6,w.y*.9),4); shine=.25; }
    else if(mt<6.5){ float k=fbm(w.xz*1.7+w.y*2.3,5), k2=vn(vec2(u,y)*9.); base*=.55+.9*k+.25*(k2-.5); n=normalize(n+.55*(vec3(vn(w.yz*5.),vn(w.zx*5.),vn(w.xy*5.))-.5)); base=mix(base,vec3(.055,.075,.025),smoothstep(.52,.75,fbm(w.xz*.9+4.,4))*smoothstep(.2,.8,n.y)*.8); base*=.45+.55*smoothstep(.02,.35,w.y); shine=.2; } }
  vec3 r=reflect(-v,n), rc=reflect(-v,coat); float night=smoothstep(.85,.30,SKYL.g);
  float dif=max(dot(n,SUN),0.), hs=max(dot(n,normalize(v+SUN)),0.), f=pow(1.-max(dot(n,v),0.),5.);
  vec3 amb=SKYL*vec3(.55,.60,.66)*(.42+.5*n.y+.25*max(-n.z,0.));
  vec3 c; if(metal) c=col*(sky(r,3.2)*1.15+amb*.16)+SUNC*pow(hs,120.)*3.;
  else { c=base*(amb+SUNC*dif*1.3+SKYL*.35*max(dot(n,normalize(vec3(-.4,.7,-.6))),0.)); c+=sky(r,rub?6.:3.5)*(rub?.05:.07+.6*f)*shine+SUNC*pow(hs,rub?24.:140.)*(rub?.18:1.6*min(shine,1.)); }
  if(foil>0.){ vec3 ir=1.+.32*cos(6.2832*(vec3(0.,.33,.67)+nd*1.4+lp.z*22.)); c=mix(c,(col*1.05+.05)*ir*sky(r,3.4)*1.5+SUNC*(col+.1)*pow(max(dot(n,normalize(v+SUN)),0.),26.)*1.5,foil*.62); }
  if(mt>8.5&&mt<10.){ float fc=.045+.7*pow(1.-max(dot(coat,v),0.),5.); c+=sky(rc,1.4)*fc*1.25+SUNC*pow(max(dot(coat,normalize(v+SUN)),0.),420.)*4.5; } // blanke lak
  if(mt>9.99&&mt<11.){ c+=base*(SUNC*pow(max(dot(-v,SUN),0.),2.)*.5+SKYL*.16*(1.-abs(nd)))+glit*(col*.6+.4)*(SKYL*1.2+SUNC*1.2); }
  if(mt>3.5&&mt<4.5){ float hh=h21(floor(w.xz*.7)+floor(w.y*.45)), on=step(.42,hh)*(night+.55*smoothstep(.95,.7,SKYL.g)*(1.-night)); c+=vec3(1.25,.68,.26)*on*(.6+.6*fract(hh*17.))*(.8+.4*vn(w.xy*3.+w.z)); }
  if(mt>6.5&&mt<7.5) c=mix(col*(.35+.4*SKYL),vec3(3.2,2.0,.95),max(night,.5*smoothstep(.95,.7,SKYL.g)));
  if(max(col.r,col.g)>1.2) c+=col*.55*clamp(1.-SKYL.g,0.,1.); // breeklichtje in de top van de dobber
  float al=mt>11.99?.20+.75*pow(1.-abs(dot(coat,v)),2.5)+.6*pow(hs,140.):1.; if(S.y>1.5&&S.y<2.5){ c=mix(uwFog(w.y),c*vec3(1.,1.05,.75)+col*.10,exp(-length(w-E)*.34)); c*=1.35; } else if(w.y<0.&&S.y>.5&&S.y<1.5){ float d=-w.y/.75; vec3 q=normalize(w-E); c=mix(vec3(.030,.040,.020)*FL,c*vec3(.8,.9,.6),exp(-d*.5)); al*=exp(-d*(.42+S.z))*(1.-pow(1.-clamp(-q.y,0.,1.),5.)); }
  if(S.w>.5) c=mix(c,hazeAt(-v),1.-exp(-length(w-E)*hz*HZ));
  if(S.y>2.5&&w.y<.004) discard; o=vec4(show_(c),al); }`;

/** Snoek: lijf langs z (kop naar +z), golft vanaf de kop naar de staart. */
export const FISH_VS = `${HEAD}${CAM}
layout(location=0) in vec3 a; layout(location=1) in vec3 n; layout(location=2) in vec3 m; layout(location=3) in vec3 s;
uniform vec3 P; uniform vec4 A; uniform vec3 W; uniform float roll; uniform vec2 gill; out vec3 nn,w,tt; out vec3 q,sc; out vec2 loc;
void main(){ float L=A.x; float t=.5-a.z; float env=.12+t*t; float ph=W.x-t*W.z; float dx=W.y*env*sin(ph), sl=W.y*env*cos(ph)*W.z;
  vec3 p=a; if(m.z<.5) p.x+=sign(a.x)*gill.y*smoothstep(gill.x-.11,gill.x-.004,t)*step(t,gill.x+.001)*smoothstep(.085,.02,abs(a.y)); p.x+=dx; vec3 k=normalize(vec3(n.x,n.y,n.z+n.x*sl)); float cr=cos(roll),sr=sin(roll);
  p.xy=mat2(cr,sr,-sr,cr)*p.xy; k.xy=mat2(cr,sr,-sr,cr)*k.xy; vec3 up=vec3(-sr,cr,0.);
  float cy=cos(A.y),sy=sin(A.y),cp=cos(A.z),sp=sin(A.z);
  vec3 f=vec3(sy*cp,sp,cy*cp), r=vec3(cy,0.,-sy), u=cross(f,r);
  vec3 g=P+L*(r*p.x+u*p.y+f*p.z); if(A.w>.5&&A.w<1.5) g.y=min(g.y,0.)*.75+max(g.y,0.); nn=r*k.x+u*k.y+f*k.z; tt=-f; w=g; q=m; sc=s; loc=vec2(a.y,a.x); gl_Position=proj(g); }`;
export const FISH_FS = `${HEAD}${COMMON}${UWFOG}
in vec3 nn,w,tt; in vec3 q,sc; in vec2 loc; uniform vec3 E; uniform vec4 A; uniform float show,kind; out vec4 o;
/* Snoekbaars deelt de bouw van de baars en roofblei die van de voorn; hun kleur staat apart. */
bool isZb(){ return kind>6.5&&kind<7.5; } bool isRb(){ return kind>7.5; } float base_(){ return kind>7.5?1.:kind>6.5?3.:kind; }
#define kind base_()
/** Dakpansgewijs overlappende schubben: geeft plek binnen de schub en zijn nummer. */
vec4 scales(vec2 p){ float best=1e3; vec2 bq=vec2(0.),bi=vec2(0.); vec2 b=floor(vec2(p.x,p.y*2.)); for(int j=-1;j<=2;j++) for(int i=-2;i<=1;i++){ float r=b.y+float(j); vec2 c=vec2(b.x+float(i)+.5*mod(r,2.)+.12*(h21(vec2(b.x+float(i),r))-.5),r*.5+.06*(h21(vec2(r,b.x+float(i)))-.5)), d=p-c; if(length(d*vec2(.92,1.12))<.72&&c.x<best){ best=c.x; bq=d; bi=vec2(b.x+float(i),r); } } return vec4(bq,bi); }
vec3 pick(vec3 a,vec3 b,vec3 c,vec3 d,vec3 e){ return kind<.5?a:kind<1.5?b:kind<2.5?c:kind<3.5?d:e; } // snoek, blankvoorn, rietvoorn, baars, brasem
vec3 zwaar(vec3 a,vec3 k,vec3 m){ return kind<4.5?a:kind<5.5?k:m; } // karper, meerval
void main(){ vec3 n=normalize(nn),v=normalize(E-w); if(dot(n,v)<0.) n=-n; float part=q.z,t=q.x,h=q.y; vec3 T=normalize(tt), B=normalize(cross(n,T)); bool Pk=kind<.5,Pe=kind>2.5&&kind<3.5,Br=kind>3.5&&kind<4.5,Ka=kind>4.5&&kind<5.5,Me=kind>5.5, Zb=isZb(), Rb=isRb();
  vec3 col=vec3(0.), metal=vec3(0.); float wet=1., rough=.28, al=1., thru=0.; vec3 film=n;
  if(part<.5){ float y=loc.x; vec2 p=sc.xy; float det=smoothstep(.75,.22,length(fwidth(p))), hl=Pk?.232:Zb?.234:Rb?.180:Pe?.214:Ka?.196:Me?.186:.163; // hl = eind van de kop
    float END=Pk?.868:Br||Ka?.844:Me?.915:Pe?.864:.856, hy=Pk?.027:Me?.020:Zb||Rb?.036:Ka?.050:.044; if(t>END-.024+.020*(1.-loc.x*loc.x/(hy*hy))-.007*abs(fract(p.y)-.5)*2.) discard; float big=fbm(vec2(t*9.+kind*5.,y*22.),4), fine=fbm(vec2(t*70.,y*150.),3), head=1.-smoothstep(hl-.012,hl+.006,t+(Pk?.6:1.)*y*y*4.);
    vec3 bk=zwaar(pick(vec3(.026,.030,.012),vec3(.030,.044,.040),vec3(.060,.055,.020),vec3(.024,.034,.014),vec3(.040,.040,.030)),vec3(.050,.046,.018),vec3(.016,.018,.012)), sd=zwaar(pick(vec3(.080,.080,.030),vec3(.205,.225,.215),vec3(.265,.215,.105),vec3(.140,.150,.060),vec3(.155,.138,.092)),vec3(.235,.165,.055),vec3(.082,.080,.048)), be=zwaar(pick(vec3(.52,.47,.33),vec3(.56,.56,.52),vec3(.56,.47,.30),vec3(.58,.53,.41),vec3(.40,.36,.27)),vec3(.52,.40,.19),vec3(.46,.43,.35));
    if(Zb){ bk=vec3(.034,.038,.026); sd=vec3(.175,.180,.125); be=vec3(.60,.58,.50); } if(Rb){ bk=vec3(.026,.038,.042); sd=vec3(.215,.245,.250); be=vec3(.62,.63,.60); }
    float hh=h+(big-.47)*.30; col=mix(sd,bk,smoothstep(Pk?.15:.30,Pk?.95:.86,hh)); col=mix(be,col,smoothstep(Pk?-.86:-.95,Pk?-.38:-.45,hh)); float flank=smoothstep(-1.,-.55,h)*smoothstep(.93,.38,hh);
    float met=zwaar(pick(vec3(.20),vec3(.92),vec3(.62),vec3(.34),vec3(.50)),vec3(.55),vec3(.05)).x*flank; vec3 mc=zwaar(pick(vec3(.58,.55,.32),vec3(.80,.84,.83),vec3(.92,.79,.50),vec3(.70,.70,.42),vec3(.72,.66,.50)),vec3(.88,.66,.33),vec3(.40,.40,.32)); if(Zb){ met=.46*flank; mc=vec3(.80,.78,.58); } if(Rb){ met=1.05*flank; mc=vec3(.80,.86,.88); }
    vec4 S=scales(p); vec2 sq=S.xy; float R=length(sq*vec2(.92,1.12))/.72, rim=smoothstep(.70,1.,R), rnd=h21(S.zw+.5), body=(Me?0.:1.)*(1.-head)*det*smoothstep(-1.02,-.9,h)*smoothstep(1.02,.95,h);
    if(Pk){ // lichte bonen in golvende rijen, grillig van maat, en gemarmerde kop
      vec2 g=vec2(t*29.+.5*sin(y*60.),(y+.006*sin(t*31.))*66.); g.x+=.5*mod(floor(g.y),2.)+.35*h21(vec2(floor(g.y),4.)); vec2 id=floor(g), f=fract(g)-.5; f+=(vec2(h21(id),h21(id+9.))-.5)*vec2(.42,.36); f.y+=.5*f.x*(h21(id+5.)-.5);
      float k=h21(id+21.), sz=mix(.46,1.02,k); float sp=smoothstep(1.,.62,length(f*vec2(1.55,2.35)/sz)+(vn(p*.55)-.5)*.55)*step(.10,k); sp*=(1.-head)*smoothstep(-.80,-.50,h)*smoothstep(1.,.70,h)*smoothstep(.86,.80,t);
      col=mix(col,vec3(.315,.300,.150)*(.8+.4*fine),sp*.84); float ve=fbm(vec2(t*52.,y*95.)+2.*vec2(fbm(vec2(t*30.,y*50.),2)),4); col=mix(col,mix(vec3(.020,.024,.008),vec3(.22,.195,.075),smoothstep(.40,.62,ve)),head*smoothstep(-.62,-.15,h)*.80);
      col+=vec3(.11,.095,.035)*smoothstep(.42,.10,length(sq-vec2(.36,0.)))*body*flank*.8; }
    if(Zb){ float bar=0.; for(int i=0;i<10;i++){ float fi=float(i), c=.225+.066*fi+.014*(h21(vec2(fi,2.))-.5)+.010*sin(y*55.+fi*3.), wd=(.013+.010*h21(vec2(fi,7.)))*mix(.5,1.2,smoothstep(-.5,.7,h)); bar=max(bar,smoothstep(wd,wd*.25,abs(t-c+(fine-.45)*.030))*smoothstep(-.45,.15,h+(h21(vec2(fi,5.))-.5)*.5)*smoothstep(.87,.83,t)); } bar*=smoothstep(.30,.56,fbm(vec2(t*42.,y*60.),4)); col=mix(col,vec3(.026,.028,.017),bar*.78*(1.-head)); float mar=fbm(vec2(t*38.,y*70.)+2.,4); col=mix(col,vec3(.040,.042,.026),head*smoothstep(-.1,.5,h)*smoothstep(.42,.60,mar)*.7); met*=1.-.6*bar; }
    if(Pe&&!Zb){ float bar=0.; for(int i=0;i<8;i++){ float fi=float(i), c=.236+.083*fi+.010*(h21(vec2(fi,2.))-.5)+.012*sin(y*40.+fi*2.), wd=(.021+.010*h21(vec2(fi,7.)))*mix(.34,1.15,smoothstep(-.75,.75,h)), lo=mix(-.75,-.30,h21(vec2(fi,5.))); bar=max(bar,smoothstep(wd,wd*.42,abs(t-c+(fine-.45)*.016))*smoothstep(lo-.18,lo+.22,h)*smoothstep(.86,.82,t)); } col=mix(col,vec3(.018,.024,.009),bar*.86*(1.-head*.75)); met*=1.-.75*bar; }
    if(Me){ // gemarmerde, schubloze huid
      vec2 g=vec2(t*17.,y*30.); float ma=fbm(g+2.6*vec2(fbm(g*.8+3.,3),fbm(g*.8+11.,3)),5), m2=fbm(g*3.4+7.,4); col=mix(col,vec3(.205,.190,.105),smoothstep(.50,.64,ma+.16*(m2-.5))*smoothstep(-.85,-.25,h)*smoothstep(1.02,.45,h)*.72); col=mix(col,vec3(.012,.014,.010),smoothstep(.47,.33,ma)*smoothstep(-.75,-.1,h)*.65); col*=.82+.36*fine; }
    // Schubben: elke schub vangt het licht net anders, met pigment langs de vrije rand
    float shade=1.; { float pig=zwaar(pick(vec3(.30),vec3(.42),vec3(.46),vec3(.34),vec3(.40)),vec3(.62),vec3(0.)).x*mix(.55,1.25,smoothstep(-.4,.7,h)); shade*=1.-pig*rim*body; shade*=1.+(rnd-.5)*.30*body*(Pk||Pe?.6:1.); shade*=mix(1.,.80+.24*smoothstep(-.5,.3,sq.x),body); float ring=sin(R*34.)*.5+.5; shade*=1.-.07*ring*body*smoothstep(.45,.10,length(fwidth(p))*6.);
      n=normalize(n+(T*(sq.x*.34+.30*rim+(h21(S.zw+3.)-.5)*.19)+B*(sq.y*.30+(h21(S.zw+7.)-.5)*.17))*body*(Pk?.55:Pe?.6:.82)); met*=mix(1.,(.62+.76*rnd)*(1.-.62*rim),body); }
    // Zijlijn: een porie op elke schub
    { float lt=clamp((t-hl)/(.84-hl),0.,1.), ly=(Pe?1.9:Pk?.8:-1.1)*sin(lt*3.14)*(Pe?1.:1.3)+(Pe?.6:.1); float row=smoothstep(.30,.10,abs(p.y-ly))*body*smoothstep(0.,.03,lt); shade*=1.-row*.55*smoothstep(.34,.12,abs(sq.y))*smoothstep(.42,.16,abs(sq.x-.12)); }
    // Kop: glad, met poriën en parelmoer op het kieuwdeksel
    { float op=smoothstep(.055,.10,t)*head*smoothstep(-.9,-.2,h)*smoothstep(.75,.25,h); col=mix(col,col*.80+zwaar(pick(vec3(.02,.018,.004),vec3(.07,.07,.06),vec3(.10,.07,.02),vec3(.05,.05,.012),vec3(.06,.045,.02)),vec3(.075,.050,.012),vec3(.010)),op*(.4+.8*big)); met=mix(met,met*(.45+1.1*fbm(vec2(t*30.,y*34.)+4.,4)),head); float po=smoothstep(.30,.16,length(fract(vec2(t*165.,y*165.)+.35*vec2(vn(vec2(t*90.,y*90.)),vn(vec2(y*90.,t*90.))))-.5))*step(.72,h21(floor(vec2(t*165.,y*165.)))); shade*=1.-.13*po*head*det; n=normalize(n+(T*(fbm(vec2(t*60.,y*60.),3)-.45)+B*(fbm(vec2(y*60.,t*60.)+9.,3)-.45))*.40*head); film=normalize(film+(T*(vn(vec2(t*40.,y*40.))-.5)+B*(vn(vec2(y*40.,t*40.)+3.)-.5))*.10); }
    // Roze zweem bij de keel en de vinaanzet, vlekjes slijm, donkere plooien
    col=mix(col,vec3(.50,.16,.11),(smoothstep(.030,.0,abs(t-hl-.012))*smoothstep(-.35,-.85,h)*.30+smoothstep(.05,.0,t)*smoothstep(-.2,-.7,h)*.14)*(Pk?.5:1.)); shade*=.84+.34*big; shade*=.93+.14*fine; shade*=1.-.86*clamp(sc.z,0.,1.); met*=1.-.8*sc.z; col*=shade; metal=mc*met; rough=mix(.30,.20,flank);
    film=normalize(mix(film,n,.42)+(T*(fine-.45)+B*(vn(vec2(y*120.,t*60.))-.5))*.07);
  } else if(part>5.5&&part<6.5){ // oog: pupil, metalige iris, donkere rand
    float r=length(sc.xy), a=atan(sc.y,sc.x); vec3 iris=zwaar(pick(vec3(.50,.36,.07),vec3(.42,.080,.028),vec3(.50,.24,.04),vec3(.36,.22,.05),vec3(.46,.38,.20)),vec3(.44,.27,.06),vec3(.26,.21,.09)); if(Zb) iris=vec3(.40,.40,.30); if(Rb) iris=vec3(.56,.48,.20); float pr=length((sc.xy-vec2(.035,0.))*vec2(Pk?.86:.96,1.)); float streak=.62+.75*fbm(vec2(a*5.,r*3.),4);
    col=iris*streak*mix(1.15,.55,smoothstep(.45,.95,r)); if(kind>.5&&kind<2.5) col=mix(col,vec3(.62,.50,.26)*streak,smoothstep(.10,.0,abs(r-.50))*.7); col=mix(col,col*.35,smoothstep(.15,.75,sin(a)-.05)*.75); col=mix(vec3(.004),col,smoothstep(.40,.45,pr)); col+=vec3(.55,.45,.20)*smoothstep(.045,.0,abs(pr-.455))*.55; col=mix(col,vec3(.018,.016,.010),smoothstep(.80,.96,r)); metal=iris*1.3*smoothstep(.45,.52,pr)*smoothstep(.92,.75,r)*.5; rough=.05; wet=2.6;
    if(Zb){ col=mix(col,vec3(.20,.24,.21),smoothstep(.50,.05,pr)*.55); metal+=vec3(.34,.38,.34)*smoothstep(.75,.1,r); } // glasoog
  } else if(part>6.5&&part<7.5){ // bekdraad
    col=zwaar(vec3(.1),vec3(.30,.17,.07),mix(vec3(.10,.095,.065),vec3(.30,.27,.20),smoothstep(.2,1.,t)))*(.8+.4*vn(vec2(t*40.,h*3.))); rough=.35; wet=.8; thru=.3;
  } else { // vin: stralen die zich vertakken, met dun vlies ertussen
    float spiny=step(7.5,part), u=h, r=sc.x, aa=fwidth(r), f=abs(fract(r)-.5), id=floor(r); float sp1=.25*smoothstep(.34,.80,t)*(1.-spiny), f1=abs(f-sp1), f2=abs(f1-.115*smoothstep(.62,1.,t)*(1.-spiny)); float wd=mix(.17,.055,sqrt(t))*(spiny>.5?.62:1.); float ray=smoothstep(wd+aa*.9,max(wd-aa*.6,0.),f2); ray=mix(ray,wd*3.2,smoothstep(.35,.9,aa)); float lead=smoothstep(1.35,.25,r)*(part<2.5?1.:.6); ray=max(ray,lead*.9);
    float seg=smoothstep(.22,.05,abs(fract(t*(26.+8.*h21(vec2(id,part))))-.5))*smoothstep(.25,.05,aa); vec3 c0=zwaar(pick(vec3(.15,.088,.028),part<1.5?vec3(.085,.082,.062):part>2.5&&part<3.5?vec3(.125,.085,.055):vec3(.34,.105,.040),part<1.5?vec3(.20,.075,.028):vec3(.47,.050,.014),part<1.5||spiny>.5?vec3(.095,.095,.042):vec3(.50,.085,.014),vec3(.055,.050,.042)),part<1.5?vec3(.080,.066,.028):part<2.5||part>3.5?vec3(.30,.115,.030):vec3(.17,.090,.030),vec3(.115,.100,.062)), c1=zwaar(pick(vec3(.27,.120,.036),part<1.5?vec3(.13,.115,.090):part>2.5&&part<3.5?vec3(.20,.105,.062):vec3(.46,.120,.036),part<1.5?vec3(.33,.085,.028):vec3(.60,.045,.012),part<1.5||spiny>.5?vec3(.15,.145,.065):vec3(.62,.095,.012),vec3(.050,.045,.040)),part<1.5?vec3(.11,.090,.040):part<2.5||part>3.5?vec3(.38,.135,.030):vec3(.24,.115,.035),vec3(.085,.074,.050));
    if(Zb){ c0=part<3.5&&part!=2.||spiny>.5?vec3(.150,.150,.105):vec3(.240,.205,.140); c1=part<3.5&&part!=2.||spiny>.5?vec3(.190,.185,.125):vec3(.300,.250,.165); } if(Rb){ c0=part<1.5||part>2.5&&part<3.5?vec3(.085,.095,.095):vec3(.270,.150,.110); c1=part<1.5||part>2.5&&part<3.5?vec3(.070,.078,.080):vec3(.350,.130,.085); }
    float pat=fbm(vec2(u*9.+part*3.,t*5.),4); col=mix(c0,c1,smoothstep(0.,.75,t+.25*(pat-.5))); vec3 rc=mix(col*.8,vec3(.30,.25,.17),.12); if(part>2.5&&part<3.5) col=mix(zwaar(pick(vec3(.10,.09,.035),vec3(.20,.21,.20),vec3(.26,.20,.10),vec3(.15,.15,.06),vec3(.14,.125,.085)),vec3(.19,.135,.05),vec3(.06,.058,.036)),col,smoothstep(.16,.42,t)); col=mix(col*(.72+.5*pat),rc*(1.-.30*seg),ray); if(!Pk) col=mix(col,vec3(.030,.028,.024),smoothstep(.80,1.02,t)*(part>2.5&&part<3.5?.55:part<1.5?.35:.12));
    if(Pk){ float bl=smoothstep(.50,.60,fbm(vec2(t*4.6,u*(part<3.5?6.5:3.))+part*3.7,4)); col=mix(col,vec3(.030,.026,.010),bl*.86*smoothstep(-.05,.18,t)); }
    if(Zb&&(spiny>.5||part<1.5||part>2.5&&part<3.5)){ float dots=smoothstep(.34,.16,length(vec2((fract(r)-.5)*.75,(fract(t*5.2+.12*sin(u*21.))-.5)*1.15)))*smoothstep(.06,.16,t); col=mix(col,vec3(.022,.024,.016),dots*.85); }
    if(spiny>.5&&!Zb) col=mix(col,vec3(.010),smoothstep(.16,.07,length(vec2((u-.885)*1.15,(t-.52)*.36)))*.92);
    // Gerafelde rand: het vlies wijkt terug tussen de stralen
    float gap=spiny>.5?.34*pow(clamp(f*2.,0.,1.),1.4)*(1.-.6*u):.035+.055*h21(vec2(id,9.))*smoothstep(.0,.3,f1)+.03*vn(vec2(r*3.,part)); float edge=1.-gap*(1.-ray*.8), cut=smoothstep(edge+fwidth(t),edge-fwidth(t),t); float tear=smoothstep(.012,.0,abs(fract(r)-.02-.02*sin(t*9.)))*step(.80,h21(vec2(id,31.+part)))*smoothstep(.55,.95,t); al=mix(mix(.80,.42,smoothstep(.05,.7,t)),.97,ray)*cut*(1.-tear); al=max(al,smoothstep(.10,.0,t)); if(al<.02) discard;
    n=normalize(n+(ray-.4)*cross(n,T)*.05+T*(fract(r)-.5)*.35*(1.-ray)); film=n; thru=1.-.55*ray; rough=.46; wet=.42;
  }
  // Licht: zacht hemellicht, zon, en een natte huid die de lucht en de oever spiegelt
  vec3 kl=mix(SKYL,vec3(1.),show*.55), key=normalize(vec3(-.42,.78,-.46)); float sky=.5+.5*n.y, nv=max(dot(n,v),0.), kd=max(dot(n,key),0.), sd=max(dot(n,SUN),0.);
  vec3 c=col*(kl*(vec3(.50,.56,.63)*(.30+.85*sky)+vec3(1.02,.96,.88)*kd*mix(.45,1.15,show))+SUNC*sd*1.35);
  float flat_=step(2.5,A.w); c*=mix(1.,.50,flat_);
  vec3 rr=reflect(-v,n), rf=reflect(-v,film); vec3 G=vec3(.055,.065,.035)*kl, H=vec3(.62,.68,.72)*kl; float cam=mix(.50,1.,smoothstep(.995,.80,dot(rr,v)));
  vec3 e1=mix(G,H,smoothstep(-.35,.45,rr.y+.22*(vn(rr.xz*3.+5.)-.5)))*cam+vec3(1.25,1.15,1.)*kl*pow(max(dot(rr,key),0.),9.)*.85+SUNC*pow(max(dot(rr,SUN),0.),10.)*1.1;
  vec3 iri=1.+.09*cos(6.2832*(vec3(0.,.33,.67)+nv*1.25+loc.x*3.)); e1*=mix(1.,.34+.75*smoothstep(.25,.75,fbm(rr.xz*2.6+vec2(3.,8.),3)),flat_); c+=metal*e1*iri*mix(show>.5?1.:.8,.72,flat_);
  float fr=.035+.60*pow(1.-max(dot(film,v),0.),4.2); vec3 e2=mix(G,H,smoothstep(-.1,.55,rf.y)); vec3 hv=normalize(v+key), hs=normalize(v+SUN); float pw=mix(520.,70.,rough*2.);
  c+=wet*(e2*fr*.75+kl*vec3(1.,.97,.92)*(pow(max(dot(film,hv),0.),pw)*1.15+pow(max(dot(film,hv),0.),pw*.10)*.050)+SUNC*(pow(max(dot(film,hs),0.),pw)*1.6+pow(max(dot(film,hs),0.),pw*.12)*.09));
  if(thru>0.) c+=col*thru*(SUNC*pow(max(dot(-v,SUN),0.),3.)*1.3+kl*vec3(.42,.42,.38)*max(-dot(n,key)*.5+.5,0.))*.7;
  if(A.w>1.5&&A.w<2.5){ c=mix(uwFog(w.y),c*vec3(1.,1.05,.75),exp(-length(w-E)*.34))*1.35; } else if(w.y<0.&&show<.5){ float dep=-w.y/.75; vec3 vv=normalize(w-E); float f5=pow(1.-clamp(-vv.y,0.,1.),5.); c=mix(vec3(.030,.040,.020)*FL,c*vec3(.8,.9,.6),exp(-dep*1.5)); al*=exp(-dep*1.15)*(1.-f5); }
  o=vec4(finish(c),al); }`;

export const DROP_VS = `${HEAD}${CAM}
layout(location=0) in vec4 a; uniform float ph; out float l; void main(){ gl_Position=proj(a.xyz); l=a.w; gl_PointSize=clamp(ph*K.y*.016*a.w/gl_Position.w,1.,26.); }`;
export const DROP_FS = `${HEAD}${COMMON}
in float l; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.) discard; o=vec4(finish(FL*mix(vec3(.55,.56,.55),vec3(1.5,1.15,.85),smoothstep(.2,-.8,q.y+q.x*.4))),(1.-d)*.75*min(l*2.,1.)); }`;

/** Regen: dunne strepen op drie afstanden, vast aan de wereld zodat ze meedraaien. */
export const RAIN_FS = `${HEAD}${COMMON}
in vec2 uv; out vec4 o; uniform vec3 R,U,F; uniform vec2 K; uniform float T;
void main(){ vec2 n=uv*2.-1.; vec3 d=normalize(F+R*n.x/K.x+U*n.y/K.y); float az=atan(d.x,d.z), el=d.y/length(d.xz), a=0.;
  for(int i=0;i<3;i++){ float fi=float(i), N=34.+34.*fi; vec2 p=vec2((az+el*.05*WIND)*N,el*(3.2+1.6*fi)); float c=floor(p.x), h=h21(vec2(c,fi*7.)); p.y+=T*(3.6-.55*fi)*(.85+.3*h)+h*20.; float r=h21(vec2(c,floor(p.y)+fi*31.)); if(r>.5*RAIN) continue;
    float x=abs(fract(p.x)-.5-.5*(h21(vec2(floor(p.y),c))-.5)), y=fract(p.y), len=.30+.25*h; a+=smoothstep(.034+.014*fi,.0,x)*smoothstep(0.,.05,y)*smoothstep(len,len*.4,y)*(.42-.07*fi); }
  o=vec4(finish(L_hor.rgb*1.9),min(a,.6)*.8); }`;
