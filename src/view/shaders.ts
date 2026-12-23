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
vec3 skyAt(sampler2D env,float az,float s,float lod,float T){ vec3 a=textureLod(env,envUv(az,s),lod).rgb; float k=smoothstep(.15,.30,s); if(k<=0.) return a;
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
  if(land.w>.5){ float D=560., x=(az+.17)*D, y=s*D+1.75; float w=y<21.?3.1:y<23.?3.5:mix(3.1,.15,(y-23.)/21.), a=smoothstep(.35,-.35,abs(x)-w)*step(y,44.), nave=smoothstep(.35,-.35,abs(x+13.)-10.5)*step(y,8.+max(0.,5.5-abs(y-8.)*0.)*step(abs(x+13.),10.5)-max(0.,abs(x+13.)-7.)); vec3 k=mix(vec3(.16,.075,.05),vec3(.075,.085,.095),step(23.,y))*FL*(.8+.5*step(0.,-x*SUN.x)); if(abs(x)<.9&&y>14.&&y<18.) k*=.45; c=mix(c,mix(k,haze*.82,1.-exp(-D*.0016*HZ)),max(a,nave*.9)); }
  // Nevelsluier boven het water
  float yb=s*66.+1.75; c=mix(c,haze*.8,min(.20*HZ,.8)*exp(-pow(max(yb-.3,0.)*.62/sqrt(max(HZ,1.)),2.))*(.4+.9*fbm(vec2(cos(az),sin(az))*8.+yb*.4,4)));
  o=vec4(sqrt(clamp(c/4.,0.,1.)),1.);
}`;

export const waterFs = () => `${HEAD}${COMMON}${ENVMAP}${pondGlsl()}
in vec2 uv; out vec4 o;
uniform vec3 E,R,U,F; uniform vec2 K; uniform float T; uniform sampler2D env,noi,refl; uniform vec4 rings[8];
vec3 envAt(float az,float s,float lod){ vec3 q=skyAt(env,az,s,lod,T); return q*q*4.; }
/** Kringen van regendruppels. */
vec2 drops(vec2 p,float t){ vec2 s=vec2(0.); for(int i=0;i<3;i++){ float fi=float(i),c=.30+.17*fi; vec2 g=p/c+fi*7.3, id=floor(g); float h=h21(id+fi*13.), ph=t*(1.15+.3*h)+h*7.; float k=floor(ph), a=fract(ph); if(h21(id+k*3.1)>.62*RAIN) continue; vec2 q=fract(g)-.5-.42*(vec2(h21(id+k),h21(id+k+5.))-.5); float d=length(q)+1e-4, w=(d-a*.30)*c; s+=q/d*sin(w*150.)*exp(-w*w*1500.)*(1.-a)*(1.-a)*smoothstep(.5,.36,max(abs(fract(g.x)-.5),abs(fract(g.y)-.5))); } return s; }
/** Spiegelbeeld opzoeken langs een teruggekaatste straal. */
vec3 mirror(vec3 p,vec3 r,float lod){ vec3 q=p+vec3(r.x,-r.y,r.z)*26.-E; float w=max(dot(q,F),.5); vec2 c=vec2(dot(q,R)*K.x,dot(q,U)*K.y)/w*.5+.5; vec3 t=textureLod(refl,clamp(c,.004,.996),lod).rgb; return t*t*4.; }
vec2 slopes(vec2 p,float wind,out float fineAmp){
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
    c=mix(GROUND0,GROUND1,g*.7+(f1-.5)*nr+.2*(f2-.5)*nr); c*=.72+.5*fbm(p.xz*vec2(1.3,1.3)+4.,3); c=mix(vec3(.05,.04,.022)*(.6+f1),c,smoothstep(.1,.9,-sd+.5*(f1-.5)));
    c*=vec3(.62,.66,.70)*SKYL+SUNC*.55+SUNC*.9*pow(max(dot(d,SUN),0.),4.); c=mix(c,hazeAt(d),1.-exp(-t*.011*HZ));
  } else {
    float wind=mix(.22,1.15,smoothstep(.36,.66,texture(noi,p.xz*vec2(.006,.013)+vec2(T*.0016,0.)).b));
    wind*=(smoothstep(.2,6.,sd)*.75+.25)*WIND*WAVE; float fa; vec2 sl=slopes(p.xz,wind,fa);
    for(int i=0;i<8;i++){ vec4 r=rings[i]; if(r.w<=0.) continue; vec2 q=p.xz-r.xy; float dd=length(q)+1e-3, w=dd-.55*r.z-.05;
      sl+=q/dd*sin(w*17./(.6+.4*r.w))*exp(-w*w*(9./(.5+r.w)))*.34*r.w*exp(-r.z*1.1)/(1.+dd*.35); }
    if(RAIN>.01&&t<34.) sl+=drops(p.xz,T)*.55*smoothstep(34.,6.,t);
    vec3 nn=normalize(vec3(-sl.x,1.,-sl.y)); float cs=max(dot(-d,nn),.02);
    float fr=.02+.98*pow(1.-cs,5.); fr=min(fr,.93);
    vec3 rd=reflect(d,nn); rd.y=abs(rd.y)+.002; float rl=length(rd.xz), rs=rd.y/rl;
    float sg=(.010+.022*smoothstep(3.,40.,t))*(.35+wind), lod=.2+1.8*smoothstep(4.,40.,t)*wind;
    vec3 up=vec3(0.,sg,0.); vec3 rf=.42*mirror(p,rd,lod)+.24*mirror(p,rd+up,lod+.4)+.2*mirror(p,rd-up,lod+.4)+.14*mirror(p,rd+2.4*up,lod+.8);
    rf=min(rf,vec3(2.6));
    // Onder water: absorptie en bodem
    vec3 q=refract(d,nn,.752); float depth=bed(p.xz,sd), path=depth/max(-q.y,.2); vec2 b=p.xz+q.xz*path;
    vec3 ab=exp(-path*CLEAR); vec3 bot=vec3(0.); if(ab.g>.012){ float g1=fbm(b*3.,4), g2=vn(b*22.); bot=mix(vec3(.075,.058,.034),vec3(.21,.165,.10),g1*.8+g2*.3);
    bot=mix(bot,vec3(.045,.07,.02),max(smoothstep(.52,.7,fbm(b*1.3+5.,4)),smoothstep(.1,.5,weed(b))));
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
uniform vec3 P,X,Y,Z; uniform vec4 S; uniform vec4 G; uniform vec3 Q; out vec3 nn,w,col; out float mt;
vec2 rot(vec2 v,float t){ float s=sin(t),k=cos(t); return vec2(k*v.x-s*v.y,s*v.x+k*v.y); }
void main(){ vec3 p=a,k=n; int pt=int(m.y+.5);
  if(pt==1){ p.y-=Q.x; p.xy=rot(p.xy,G.x); k.xy=rot(k.xy,G.x); p.y+=Q.x; }
  if(pt==2){ float t=max(0.,.03-p.z); p.x+=G.y*t*t*2.6*sin(G.x-t*18.); }
  if(pt==3){ p.y-=Q.x; p.z-=Q.y; p.yz=rot(p.yz,G.y); k.yz=rot(k.yz,G.y); p.y+=Q.x; p.z+=Q.y; }
  if(pt==4){ p.y-=Q.x; p.xy=rot(p.xy,G.z); k.xy=rot(k.xy,G.z); p.y+=Q.x; p.z+=G.w; }
  vec3 g=P+S.x*(X*p.x+Y*p.y+Z*p.z); if(S.y>.5&&S.y<1.5) g.y=min(g.y,0.)*.75+max(g.y,0.); w=g; nn=X*k.x+Y*k.y+Z*k.z; col=c; mt=m.x; gl_Position=proj(g); }`;
export const PROP_FS = `${HEAD}${COMMON}${UWFOG}${ENVMAP}
in vec3 nn,w,col; in float mt; uniform vec3 E; uniform vec4 S; uniform sampler2D env; out vec4 o; // S.w = nevel
vec3 sky(vec3 d,float l){ float s=d.y/max(length(d.xz),.05); vec3 q=textureLod(env,envUv(atan(d.x,abs(d.z)+.05),abs(s)),l).rgb; q*=q*4.; return d.y<0.?q*vec3(.24,.25,.2):q*(d.z<0.?.75:1.); }
void main(){ vec3 n=normalize(nn),v=normalize(E-w); if(dot(n,v)<0.) n=-n; vec3 r=reflect(-v,n);
  float dif=max(dot(n,SUN),0.), hs=max(dot(n,normalize(v+SUN)),0.), f=pow(1.-max(dot(n,v),0.),5.);
  vec3 amb=SKYL*vec3(.55,.60,.66)*(.42+.5*n.y+.25*max(-n.z,0.));
  vec3 c; if(mt>.75&&mt<1.5) c=col*(sky(r,3.2)*1.15+amb*.16)+SUNC*pow(hs,120.)*3.;
  else { bool rub=mt>1.5; c=col*(amb+SUNC*dif*1.3+SKYL*.35*max(dot(n,normalize(vec3(-.4,.7,-.6))),0.)); c+=sky(r,rub?6.:3.5)*(rub?.05:.07+.6*f)+SUNC*pow(hs,rub?24.:140.)*(rub?.18:1.6); }
  if(max(col.r,col.g)>1.2) c+=col*.55*clamp(1.-SKYL.g,0.,1.); // breeklichtje in de top van de dobber
  float al=1.; if(S.y>1.5&&S.y<2.5){ c=mix(uwFog(w.y),c*vec3(1.,1.05,.75)+col*.10,exp(-length(w-E)*.34)); c*=1.35; } else if(w.y<0.&&S.y>.5&&S.y<1.5){ float d=-w.y/.75; vec3 q=normalize(w-E); c=mix(vec3(.030,.040,.020)*FL,c*vec3(.8,.9,.6),exp(-d*.5)); al=exp(-d*(.42+S.z))*(1.-pow(1.-clamp(-q.y,0.,1.),5.)); }
  if(S.w>.5) c=mix(c,hazeAt(-v),1.-exp(-length(w-E)*.0062*HZ));
  if(S.y>2.5&&w.y<.004) discard; o=vec4(show_(c),al); }`;

/** Snoek: lijf langs z (kop naar +z), golft vanaf de kop naar de staart. */
export const FISH_VS = `${HEAD}${CAM}
layout(location=0) in vec3 a; layout(location=1) in vec3 n; layout(location=2) in vec3 m;
uniform vec3 P; uniform vec4 A; uniform vec3 W; uniform float roll; out vec3 nn,w; out vec3 q; out vec2 loc;
void main(){ float L=A.x; float t=.5-a.z; float env=.12+t*t; float ph=W.x-t*W.z; float dx=W.y*env*sin(ph), sl=W.y*env*cos(ph)*W.z;
  vec3 p=a; p.x+=dx; vec3 k=normalize(vec3(n.x,n.y,n.z+n.x*sl)); float cr=cos(roll),sr=sin(roll);
  p.xy=mat2(cr,sr,-sr,cr)*p.xy; k.xy=mat2(cr,sr,-sr,cr)*k.xy;
  float cy=cos(A.y),sy=sin(A.y),cp=cos(A.z),sp=sin(A.z);
  vec3 f=vec3(sy*cp,sp,cy*cp), r=vec3(cy,0.,-sy), u=cross(f,r);
  vec3 g=P+L*(r*p.x+u*p.y+f*p.z); if(A.w>.5&&A.w<1.5) g.y=min(g.y,0.)*.75+max(g.y,0.); nn=r*k.x+u*k.y+f*k.z; w=g; q=m; loc=vec2(a.y,a.x); gl_Position=proj(g); }`;
export const FISH_FS = `${HEAD}${COMMON}${UWFOG}
in vec3 nn,w; in vec3 q; in vec2 loc; uniform vec3 E; uniform vec4 A; uniform float show,kind; out vec4 o;
void main(){ vec3 n=normalize(nn),v=normalize(E-w); if(dot(n,v)<0.) n=-n; float t=q.x,th=q.y,fin=q.z; vec3 col; float gloss=1.,al=1.;
  if(kind>.5){ // 1 blankvoorn, 2 rietvoorn, 3 baars, 4 brasem
    vec3 bk=kind<1.5?vec3(.045,.062,.058):kind<2.5?vec3(.075,.07,.028):kind<3.5?vec3(.045,.06,.022):vec3(.06,.055,.032);
    vec3 sd=kind<1.5?vec3(.40,.43,.41):kind<2.5?vec3(.52,.39,.15):kind<3.5?vec3(.27,.28,.10):vec3(.33,.27,.14);
    vec3 be=kind<1.5?vec3(.70,.70,.66):kind<2.5?vec3(.74,.66,.46):kind<3.5?vec3(.70,.64,.48):vec3(.56,.50,.37);
    vec3 iris=kind<1.5?vec3(.62,.13,.04):kind<2.5?vec3(.72,.42,.07):kind<3.5?vec3(.55,.36,.08):vec3(.62,.52,.28);
    if(fin<.5){ float h=th; col=mix(sd,bk,smoothstep(.35,.92,h+(vn(vec2(t*20.,h*3.))-.5)*.12)); col=mix(be,col,smoothstep(-.85,-.35,h));
      float body=smoothstep(.20,.25,t+.05*h*h);
      if(kind>2.5&&kind<3.5){ float b=sin(t*57.-1.2+.5*h+.7*vn(vec2(h*3.,t*4.))); col=mix(col,vec3(.028,.035,.014),smoothstep(.1,.7,b)*smoothstep(-.72,-.1,h)*smoothstep(.17,.23,t)*.92); }
      float ha=asin(clamp(h,-1.,1.)); vec2 sc=vec2(t*(kind>2.5&&kind<3.5?82.:54.),ha*(kind>2.5&&kind<3.5?8.5:kind>3.5?7.5:5.6)); sc.x+=.5*mod(floor(sc.y),2.); vec2 sf=fract(sc)-.5; float edge=smoothstep(.34,.6,length(sf*vec2(1.05,1.)+vec2(.16,0.)));
      col*=1.-.27*edge*body; col*=.86+.28*fbm(vec2(t*18.,h*3.+2.),4); col*=1.+.14*(h21(floor(sc))-.5)*body; n=normalize(n+vec3(0.,sf.y,sf.x)*.22*body); gloss=mix(1.9,1.5+.9*(1.-edge),body)*(kind>3.5?.75:1.);
      float line=smoothstep(.05,.0,abs(h+.12+.22*sin(clamp((t-.2)/.65,0.,1.)*3.14)))*step(.22,t)*step(.4,fract(t*46.)); col*=1.-.35*line;
      float gl=abs(length(vec2((t-.115)*9.5,h*.72+.02))-.86); col=mix(col,col*.35,smoothstep(.05,.0,gl)*step(.13,t)); float mo=smoothstep(.0045,.001,abs(loc.x+.012+t*.25))*step(t,.045); col=mix(col,vec3(.05),mo*.8);
      vec2 e=vec2(t-.078,loc.x-.017); float er=length(e); if(er<.0165&&abs(loc.y)>.012){ col=er<.0072?vec3(.004):mix(iris,iris*.45,smoothstep(.009,.0165,er)); gloss=3.; n=normalize(n+vec3(0.,e.y*36.,-e.x*36.)); }
    } else { vec3 f0=kind<1.5?(fin<1.5||(fin>2.5&&fin<3.5)?vec3(.20,.14,.11):vec3(.48,.13,.05)):kind<2.5?(fin<1.5?vec3(.33,.09,.04):vec3(.66,.07,.02)):kind<3.5?(fin<1.5?vec3(.17,.17,.10):vec3(.70,.13,.02)):vec3(.085,.075,.062);
      float ry=.55+.45*sin(th*62.); col=f0*(.55+.6*ry)*mix(1.15,.8,t); if(kind>2.5&&kind<3.5&&fin<1.5) col=mix(col,vec3(.02),smoothstep(.12,.05,length(vec2(th-.93,(t-.5)*.4)))*.9); gloss=.5; al=mix(1.,.72,t)*mix(.86,1.,ry); }
  } else if(fin<.5){ float h=th; // -1 buik, 1 rug
    vec3 bk=vec3(.034,.036,.018),sd=vec3(.118,.112,.048),be=vec3(.60,.54,.41);
    col=mix(sd,bk,smoothstep(.25,.95,h)); col=mix(be,col,smoothstep(-.78,-.25,h+(vn(vec2(t*26.,h*3.))-.5)*.3));
    // Lichte vlekken in rijen, zoals bij een volwassen snoek
    vec2 g=vec2(t*30.,h*5.4); g.x+=.5*mod(floor(g.y),2.); vec2 id=floor(g),f=fract(g)-.5; f+=(vec2(h21(id),h21(id+9.))-.5)*.45;
    float sp=smoothstep(1.,.55,length(f*vec2(1.75,2.5+1.2*h21(id+3.))))*step(.12,h21(id+21.));
    sp*=smoothstep(.17,.27,t)*smoothstep(-.72,-.4,h)*smoothstep(.98,.6,h)*smoothstep(1.,.9,t); col=mix(col,vec3(.43,.39,.20),sp*.72);
    col=mix(col,col*mix(.55,1.35,vn(vec2(t*45.,h*7.))),smoothstep(.27,.2,t)*.75);
    // Schubben
    vec2 sc=vec2(t*150.,h*22.); sc.x+=.5*mod(floor(sc.y),2.); vec2 sf=fract(sc)-.5; float sm=smoothstep(.25,.6,length(sf*vec2(1.,1.1)+vec2(.18,0.)));
    float body=smoothstep(.22,.27,t); col*=1.-.22*sm*body; col*=.72+.5*fbm(vec2(t*22.,h*3.+2.),4); n=normalize(n+vec3(sf.x,sf.y,0.)*.16*body*show); gloss=mix(1.3,.85+.5*(1.-sm),body);
    // Bek, kieuwdeksel, oog
    float jaw=smoothstep(.010,.003,abs(h+.02+2.2*t))*step(t,.12); col=mix(col,vec3(.012),jaw*.9);
    float gl=abs(length(vec2((t-.13)*8.5,h*.62+.05))-.80); col=mix(col,col*.25,smoothstep(.06,.0,gl)*step(.15,t)*smoothstep(-.95,-.6,h));
    vec2 e=vec2((t-.105)*1.,loc.x-.0165); float er=length(e); if(er<.0125&&abs(loc.y)>.012){ col=er<.0055?vec3(.004):mix(vec3(.62,.42,.08),vec3(.30,.18,.03),smoothstep(.006,.0125,er)); gloss=3.5; n=normalize(n+vec3(0.,e.y*50.,e.x*50.)); }
  } else { float ry=.6+.4*sin(th*70.); float bl=smoothstep(.5,.68,fbm(vec2(t*9.,th*12.)+fin*3.,3));
    col=mix(vec3(.16,.085,.038),vec3(.25,.14,.06),t)*(.6+.55*ry); col=mix(col,vec3(.045,.035,.018),bl*.8); gloss=.4; al=mix(1.,.80,t); }
  float dif=max(dot(n,SUN),0.), sky=.5+.5*n.y; vec3 hv=normalize(v+SUN);
  vec3 kl=mix(SKYL,vec3(1.),show*.6), key=normalize(vec3(-.45,.7,-.6)); // zacht licht uit de open lucht achter de visser
  vec3 c=col*(kl*(vec3(.50,.55,.62)*(.35+.75*sky)+vec3(.85,.80,.74)*max(dot(n,key),0.)*mix(.35,.8,show))+SUNC*dif*1.5);
  c+=kl*vec3(1.,.93,.82)*pow(max(dot(n,normalize(v+key)),0.),70.)*.42*gloss+SUNC*pow(max(dot(n,hv),0.),60.)*.8*gloss+kl*vec3(.55,.6,.64)*pow(1.-max(dot(n,v),0.),4.)*.35*gloss;
  if(fin>.5) c=c*.62+col*SUNC*pow(max(dot(-v,SUN),0.),3.)*.35;
  if(A.w>1.5){ c=mix(uwFog(w.y),c*vec3(1.,1.05,.75),exp(-length(w-E)*.34))*1.35; } else if(w.y<0.&&show<.5){ float dep=-w.y/.75; vec3 vv=normalize(w-E); float fr=pow(1.-clamp(-vv.y,0.,1.),5.); c=mix(vec3(.030,.040,.020)*FL,c*vec3(.8,.9,.6),exp(-dep*1.5)); al*=exp(-dep*1.15)*(1.-fr); }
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
