/* city.js : a night city where every building is one month of USD/CAD.
   Only needs three.js. The page calls setRide(p) or setRoof(q) as the visitor scrolls.

   How it is put together
   1. layout      : give every building lot a month, a height and a shape
   2. shaders     : windows, roads, cars and haze are drawn by small GPU programs
   3. camera      : a smooth path through a list of key positions
   4. glow (bloom): the picture is shrunk, blurred and added back on top of itself
   5. API         : setRide, setRoof, pick, toggleWindow ... */
import * as THREE from './three.module.min.js';

/* ------------------------------------------------ sizes, in metres */
const PITCH = 96;            // distance between two roads
const AVENUE = 15;           // half width of the main avenue
const STREET = 9;            // half width of every other road
const WALK = 5;              // pavement width
const HERO = { x: 0, z: -43, w: 46, d: 46, h: 300, base: 26 };
const FRONT = HERO.z + HERO.d / 2;                 // z of the hero tower's front wall (-20)
const CELL_W = HERO.w / 12, FLOOR = 3.6;           // one hero window
const ROOM_H = 6, ROOM_W = ROOM_H * 16 / 9;        // the big window you fly through
const ROOM_Y = HERO.base + FLOOR * 58.5;           // its centre height
const ROOM_DEPTH = 8;                              // how far behind the glass the room picture is
const CAR_SPEED = 11;
const GREEN = [0.085, 0.60, 0.215], RED = [0.86, 0.085, 0.04];
const RIVER = [592, 1010];                         // the river lies between these two z values

/* small repeatable random number maker, so the city is the same on every visit */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/* ------------------------------------------------ shader code that everything shares */
const COMMON = /* glsl */`
precision highp float;
uniform vec3 uCam; uniform float uTime; uniform float uPx;
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h12(i),h12(i+vec2(1,0)),f.x), mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x), f.y); }
/* the colour of the night air when you look in direction d */
vec3 airColour(vec3 d){
  float up=max(d.y,0.);
  vec3 c=mix(vec3(.180,.090,.200), vec3(.078,.045,.165), smoothstep(0.,.20,up));
  c=mix(c, vec3(.020,.013,.050), smoothstep(.08,.62,up));
  // warm city glow low down, stronger behind the hero tower
  float side=.5+.5*dot(normalize(d.xz+1e-4), vec2(-.10,-.995));
  c+=vec3(.58,.27,.14)*exp(-up*8.5)*(.05+.95*pow(side,9.));
  return c;
}
/* haze: thicker near the ground and with distance */
vec3 haze(vec3 col, vec3 wp, float keep){
  vec3 v=wp-uCam; float dist=length(v); vec3 d=v/max(dist,1e-3);
  float b=.0052, ry=d.y*b*dist; 
  float a=.0020*exp(-uCam.y*b)*dist*(abs(ry)<1e-3?1.:(1.-exp(-ry))/ry);
  a+=dist*.00010;
  float f=1.-exp(-a);
  return mix(col, airColour(vec3(d.x,max(d.y,0.)+.02,d.z))*.9, f*keep);
}
`;

/* ------------------------------------------------ buildings */
const BUILD_VS = COMMON + /* glsl */`
attribute vec3 iPos, iSize, iCol; attribute vec4 iInfo; attribute float iRoot;
varying vec3 vW, vN, vL; flat varying vec3 vSize, vCol; flat varying vec4 vInfo; flat varying float vRoot;   // flat = one exact value per building
void main(){
  vec3 p=iPos+position*iSize;
  vW=p; vN=normal; vL=position*iSize; vSize=iSize; vCol=iCol; vInfo=iInfo; vRoot=iRoot;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const BUILD_FS = COMMON + /* glsl */`
varying vec3 vW, vN, vL; flat varying vec3 vSize, vCol; flat varying vec4 vInfo; flat varying float vRoot;   // flat = one exact value per building
uniform vec4 uRoom; uniform vec4 uTog[16]; uniform int uTogN;
/* vInfo = seed, facade style, kind (0 tower, 1 podium, 2 roof box, 3 hero tower, 4 hero podium), crown height */

/* how much of a pixel is covered by the strip a..b that repeats every 1 unit.
   w is the pixel's size in the same units: this is what stops far windows from flickering */
float stripInt(float x,float a,float b){ return floor(x)*(b-a)+clamp(fract(x),a,b)-a; }
float strip(float x,float w,float a,float b){ w=max(w,1e-4); return clamp((stripInt(x+.5*w,a,b)-stripInt(x-.5*w,a,b))/w,0.,1.); }

vec3 lampColour(float h){
  vec3 c=mix(vec3(1.,.53,.17), vec3(1.,.74,.38), smoothstep(.1,.80,h));
  c=mix(c, vec3(.80,.86,1.), step(.90,h));
  c=mix(c, vec3(.66,.36,1.), step(.975,h));
  return c;
}
/* is the light on in this window (or, far away, in this little group of windows)? */
vec4 lightOf(vec2 id, float lvl, float seed, float base, float office, float least){
  float s=pow(2.,lvl); vec2 g=floor(id/s);
  float fl=h12(vec2(g.y+lvl*31., seed*91.7));
  float cl=vnoise(id*vec2(.21,.13)+seed*57.);
  float prob=base*(.15+1.75*cl*cl+.25*cl);
  prob*=mix(1., step(.30,fl), office);            // whole dark floors
  prob=max(prob,least);
  prob=mix(prob, .93, office*step(.90,fl));       // a few floors working late
  float h=h12(g+vec2(seed*311.,seed*173.+lvl*7.));
  float h2=h12(g.yx+vec2(seed*77.,lvl*3.+9.));
  float on=smoothstep(h-.02,h+.02,prob);
  float b=(.22+.75*h2+2.1*pow(h2,9.))*(1.+.42*min(lvl,3.));
  float hue=mix(h12(g+seed*13.7), h11(g.y+seed*19.), office*.75);
  return vec4(lampColour(hue)*b*on, on);
}
/* look into a window: a little box room behind the glass. f = place in the window 0..1, rd = view ray */
vec3 insideRoom(vec2 f, vec2 cell, vec3 rd, float rnd, vec3 lamp, float on, float fine){
  float depth=3.2+3.*h11(rnd*91.);
  vec3 ro=vec3(f*cell,0.);
  // never divide by zero; the push must keep the sign, or a bright line appears at eye level
  rd=vec3(rd.x<0.?min(rd.x,-1e-4):max(rd.x,1e-4), rd.y<0.?min(rd.y,-1e-4):max(rd.y,1e-4), max(rd.z,1e-3));
  vec3 inv=1./rd;
  float tx=((rd.x>0.?cell.x:0.)-ro.x)*inv.x, ty=((rd.y>0.?cell.y:0.)-ro.y)*inv.y, tz=depth*inv.z;
  float t=min(tx,min(ty,tz)); vec3 h=ro+rd*t;
  vec3 c; float deep=h.z/depth;
  vec3 paint=mix(vec3(.55,.40,.28),vec3(.42,.36,.44),h11(rnd*17.3));
  float lampX=cell.x*(.3+.4*h11(rnd*7.1));
  float fall=1./(1.+.30*dot(h-vec3(lampX,cell.y*.86,depth*.55),h-vec3(lampX,cell.y*.86,depth*.55)));
  if(t==tz){ c=paint*.75;
    vec2 q=h.xy/cell;
    float shelf=step(.18,q.y)*step(q.y,.72)*step(.58,h11(rnd*41.));           // book shelf or picture
    float px=step(.12,q.x)*step(q.x,.45);
    c=mix(c, mix(vec3(.10,.05,.04),vec3(.5,.22,.12),h12(floor(h.xy*vec2(7.,2.6))+rnd)), shelf*px);
    float sofa=step(q.y,.20+.07*step(.5,h11(floor(q.x*3.)+rnd*5.)))*step(.2,q.x);
    c=mix(c, vec3(.06,.03,.05), sofa);
  } else if(t==ty){ c=rd.y>0.? paint*1.0 : vec3(.22,.12,.07);
    if(rd.y>0.) c+=2.6*step(.08,lamp.r)*smoothstep(.55,.35,length((h.xz-vec2(lampX,depth*.5))*vec2(.7,1.)));
  } else c=paint*.6;
  c*=(.25+2.2*fall)*mix(1.15,.75,deep);
  // curtains: a soft lit cloth on some windows
  float cw=.10+.34*h11(rnd*29.)*step(.45,h11(rnd*37.));
  float cloth=max(step(f.x,cw),step(1.-cw*.8,f.x))*step(.30,h11(rnd*53.));
  vec3 cl=paint*(.50+.10*sin(f.x*cell.x*26.)*fine*fine)*(.6+.5*f.y);
  c=mix(c,cl,cloth);
  float blind=step(.72,h11(rnd*61.))*step(1.-.55*h11(rnd*67.),f.y);
  c=mix(c,paint*(.55+.15*step(.5,fract(f.y*16.))),blind);
  return c*lamp*1.35*on;
}
void main(){
  float seed=vInfo.x, style=vInfo.y, kind=vInfo.z, crown=vInfo.w;
  vec3 N=vN, V=vW-uCam; float dist=length(V); vec3 rd=V/dist;
  vec3 wall=mix(vec3(.030,.024,.040),vec3(.052,.036,.040),h11(seed*71.));
  float H=vSize.y, y=vL.y;
  vec3 col;
  float roofPart=step(.5,abs(N.y));
  // --- position on the wall, in metres
  bool sideX=abs(N.x)>.5;
  float W=sideX?vSize.z:vSize.x;
  float u=(sideX?-vL.z*sign(N.x):vL.x*sign(N.z))+.5*W;
  vec2 m=vec2(u,y); vec2 fwm=vec2(max(fwidth(u),1e-5),max(fwidth(y),1e-5));
  if(kind>2.5&&kind<3.5&&N.z>.5&&abs(vW.x-uRoom.x)<uRoom.z&&abs(vW.y-uRoom.y)<uRoom.w) discard; // the hole for the room
  if(roofPart>.5){
    vec2 q=vL.xz; vec2 e=.5*vSize.xz-abs(q); float ed=min(e.x,e.y);
    float pxw=dist*uPx;
    col=wall*(.55+.35*vnoise(q*.35+seed*9.));
    col+=vec3(.05,.028,.05)*.35;
    if(kind<.5) col+=vCol*(.22*exp(-ed*.55)+.5*smoothstep(max(.5,pxw),0.,ed)*min(1.,.9/pxw));
  } else {
    float cw=3., fh=3.3; vec2 a=vec2(.25,.30), b=vec2(.75,.80); float office=.6, base=.42, least=0.;
    if(style<.5){ cw=2.5; }                                                       // punched windows
    else if(style<1.5){ cw=3.6; a=vec2(.02,.34); b=vec2(.98,.80); office=1.; base=.50; } // long ribbons
    else if(style<2.5){ cw=1.9; a=vec2(.06,.12); b=vec2(.94,.90); office=.9; base=.40; } // glass wall
    else if(style<3.5){ cw=1.7; a=vec2(.28,.05); b=vec2(.80,.95); office=.35; base=.46; } // tall fins
    else { cw=3.2; a=vec2(.14,.24); b=vec2(.70,.82); office=.05; base=.40; }             // homes
    base*=.75+1.0*h11(seed*33.);
    if(kind>2.5){ cw=${CELL_W.toFixed(4)}; fh=3.6; a=vec2(.07,.13); b=vec2(.93,.90); office=.35; base=.80; least=.66; }
    float nx=max(1.,floor(W/cw+.5)); vec2 cell=vec2(W/nx,fh);
    vec2 uv=m/cell, fw=fwm/cell, id=floor(uv), f=fract(uv);
    float top=H-max(crown,.0)-.6;
    float floors=floor(top/fh);
    float inWin=step(id.y,floors-1.)*step(kind>.5&&kind<1.5?1.:0.,id.y)*(abs(kind-2.)<.5?0.:1.);
    float faceSeed=seed+(sideX?.37:.0)+(N.x+N.z>0.?.11:.0);
    // --- far view: windows join into groups so that a group is never smaller than a pixel
    float lod=max(0.,log2(max(fw.x,fw.y)*1.7)), l0=floor(lod), lt=lod-l0;
    vec4 L0=lightOf(id,l0,faceSeed,base,office,least);
    vec4 L=lt>.01?mix(L0,lightOf(id,l0+1.,faceSeed,base,office,least),lt):L0;
    for(int i=0;i<uTogN;i++){ vec4 t=uTog[i];                      // windows the visitor clicked
      if(abs(t.x-faceSeed)<1e-4&&abs(t.y-id.x)<.5&&abs(t.z-id.y)<.5){ L=t.w>.5?vec4(1.25,.85,.45,1.):vec4(0.); } }
    float cov=strip(uv.x,fw.x,a.x,b.x)*strip(uv.y,fw.y,a.y,b.y)*inWin;
    // --- the wall itself
    float sky=.5+.5*N.x*-.35+.25*N.z;
    vec3 light=vec3(.46,.32,.78)*sky*1.5;                            // night sky
    float wy=vW.y;
    light+=vec3(1.42,.80,.42)*(.95*exp(-wy/9.)+.20*exp(-wy/42.));    // glow from the street
    float fromTop=H-y;
    vec3 wash=vCol*((kind<.5||kind>2.5&&kind<3.5)?(1.15*exp(-fromTop/8.)+.16*exp(-fromTop/50.)+.02):.012);
    light+=wash*4.5;
    // some towers are washed with warm flood lights, like old stone skyscrapers
    float flood=step(.70,h11(seed*67.))*step(kind,1.5); light+=flood*vec3(1.55,1.06,.60)*(exp(-max(y-2.,0.)/26.)*1.3+.7*exp(-fromTop/22.)+.16); if(flood>.5) wall=vec3(.084,.077,.060);
    float pier=strip(uv.x+.5,fw.x,.44,.56), slab=strip(uv.y,fw.y,.93,1.)+strip(uv.y,fw.y,0.,.05);
    col=wall*light*(1.+.32*pier+.28*slab)+wash*.045;
    // --- glass: dark, with a faint mirror of the sky
    float fres=pow(clamp(1.-abs(dot(rd,N)),0.,1.),3.);
    vec3 R=reflect(rd,N);
    vec3 glass=vec3(.007,.006,.014)+airColour(vec3(R.x,abs(R.y)*.6+.03,R.z))*(.09+.75*fres);
    vec3 win=glass+L.rgb*(1.55+.5*smoothstep(150.,700.,dist));
    // --- close up: see into the rooms, with real frames
    float near=smoothstep(.060,.022,max(fw.x,fw.y))*inWin;
    #ifdef ROOMS
    if(near>.001){
      vec3 T=sideX?vec3(0.,0.,-sign(N.x)):vec3(sign(N.z),0.,0.);
      vec3 rl=vec3(dot(rd,T),rd.y,-dot(rd,N));
      float rnd=h12(id+faceSeed*211.);
      vec2 wf=(f-a)/(b-a);
      float lum=dot(L.rgb,vec3(.33));
      vec3 in3=insideRoom(f,cell,rl,rnd+.01,L.rgb/max(lum,.05)*min(.40+lum*.8,1.4),L.a,near);
      vec3 dim=insideRoom(f,cell,rl,rnd+.01,vec3(.022,.018,.034),1.,0.);
      vec3 w2=glass*(1.-.3*L.a)+mix(dim,in3,L.a);
      // frame bars with a lit edge, so that the window has thickness
      vec2 em=min(wf,1.-wf)*(b-a)*cell;
      float bar=min(em.x,em.y);
      float mid=cell.x>3.4?abs(wf.x-.5)*(b.x-a.x)*cell.x:9.;
      float tran=abs(wf.y-.74)*(b.y-a.y)*cell.y;
      float fr=1.-smoothstep(.07,.07+fwm.x*1.5,min(bar,min(mid-.02,tran-.01)));
      float inner=smoothstep(.20,.07,bar);
      vec3 frame=vec3(.020,.016,.022)+L.rgb*.07*(1.-step(.07,bar))+light*.012;
      w2*=1.-.45*inner; w2=mix(w2,frame,fr);
      win=mix(win,w2,near);
      // ledge shadow and panel joints on the wall
      float joint=1.-smoothstep(.0,.03+fwm.y,abs(f.y-.055)*fh);
      col*=1.-.5*joint*near;
      col+=L.rgb*.05*near*smoothstep(.30,.0,length(max(abs(f-.5*(a+b))-.5*(b-a),0.)*cell));
    }
    #endif
    col=mix(col,win,cov);
    // --- candle parts: lantern crown and thin light lines on the corners
    float du=min(u,W-u), pw=dist*uPx;
    if(kind<.5||kind>2.5&&kind<3.5){
      float wEdge=kind>2.5?.55:.34, wl=max(wEdge,pw*.8);
      float line=(1.-smoothstep(wl*.6,wl,du))*wEdge/wl;
      float seg=.75+.25*step(.06,fract(y/fh));
      float some=kind>2.5?1.:step(.55,h11(seed*47.))*(.25+.6*h11(seed*59.));
      col+=vCol*line*seg*some*(1.1+1.0*exp(-fromTop/40.));
      if(crown>0.){
        float cr=smoothstep(0.,fwm.y+.02,y-(H-crown))*(1.-smoothstep(H-.5,H-.5+fwm.y+.02,y));
        float fin=strip(u/1.15,fwm.x/1.15,.0,.68);
        float rise=clamp((y-(H-crown))/crown,0.,1.);
        // only some towers get a full lantern on top, the others just a thin line: restraint
        float full=kind>2.5?1.5:h12(vec2(seed*83.,3.)); full=kind>2.5?1.7:full>.70?.60+1.2*(full-.7)/.3:.07;
        vec3 lant=vCol*full*(.30+1.9*exp(-rise*2.2))*(.28+.72*fin)+vec3(1.,.62,.28)*.22*full*exp(-rise*7.);
        float tw=max(.35,pw*.8);
        float trim=(1.-smoothstep(tw*.5,tw,abs(y-(H-.45))))+(1.-smoothstep(tw*.5,tw,abs(y-(H-crown))));
        col=mix(col,wall*.3+lant,cr)+vCol*(.7+1.1*full)*trim*.35/tw;
      }
    }
    // --- shop fronts at street level
    float shop=(kind<1.5&&vRoot<.5)?1.-step(4.6,wy):0.;
    if(shop>.5){
      float sw=W/max(1.,floor(W/6.5)), sid=floor(u/sw), sf=fract(u/sw), sh=h12(vec2(sid,faceSeed*99.));
      vec3 tint=mix(vec3(1.,.58,.26),vec3(1.,.80,.54),h11(sh*9.));
      tint=mix(tint,vec3(.70,.48,1.),step(.95,sh)); 
      float open=step(.22,sh);
      float pane=strip(u/sw,fwm.x/sw,.05,.95)*(1.-smoothstep(3.3,3.3+fwm.y+.03,wy))*smoothstep(.35,.45+fwm.y,wy);
      
      float sign_=strip(u/sw,fwm.x/sw,.10,.90)*(1.-smoothstep(.28,.34+fwm.y,abs(wy-3.95)));
      vec3 sc=wall*light*.8;
      vec3 T2=sideX?vec3(0.,0.,-sign(N.x)):vec3(sign(N.z),0.,0.);
      vec3 inS=insideRoom(vec2(sf,wy/3.5),vec2(sw,3.5),vec3(dot(rd,T2),rd.y,-dot(rd,N)),sh+.02,vec3(1.),1.,0.);
      float stand=step(wy,.4+1.5*h12(vec2(floor(u*1.3),sh*50.)))*step(.45,h12(vec2(floor(u*1.3),sh*31.)))*step(.18,abs(fract(u*1.3)-.5)*-1.+.5);
      inS*=1.-.75*stand; 
      sc=mix(sc,tint*mix(vec3(.04),inS*1.9+vec3(.34,.24,.13)*(.5+.5*wy/3.4),open),pane*(1.-.9*strip(u/sw*3.,fwm.x/sw*3.,.0,.035)));
      sc+=tint*sign_*open*.9*(.55+.45*step(.35,h12(vec2(floor(u*3.2),sh*70.))));
      sc*=1.-.6*near*strip(u*.55,fwm.x*.55,.0,.05);
      col=sc;
    }
    // --- hero podium: the avenue runs through two lit gateways
    if(kind>3.5&&abs(N.z)>.5){
      float ax=abs(vW.x)-8.; float arch=step(abs(ax),6.4)*step(wy,6.6+2.6*sqrt(max(0.,1.-ax*ax/41.)));
      float rim=max(abs(ax)-6.4, wy-(6.6+2.6*sqrt(max(0.,1.-min(ax*ax/41.,1.)))));
      vec3 stone=vec3(.115,.085,.085)*(.35+2.6*exp(-abs(wy-10.)/7.))*(.92+.08*step(.04,fract(wy/1.3)));
      float col5=strip(u/5.8,fwm.x/5.8,.0,.22);
      if(wy<12.||wy>23.) col=stone*(light*vec3(.9,.72,.42)+vec3(.9,.58,.30)*.6)*1.3*(1.+.5*col5);
      col+=vCol*.9*(1.-smoothstep(.16,.24+fwm.y,abs(wy-24.6)))+vec3(1.,.66,.3)*1.1*exp(-abs(rim)*2.2)*step(0.,rim);
      if(arch>.5){
        vec3 r=vec3(rd.x<0.?min(rd.x,-1e-4):max(rd.x,1e-4),rd.y<0.?min(rd.y,-1e-4):max(rd.y,1e-4),max(abs(rd.z),1e-3)); vec3 o=vec3(ax,wy,0.);
        float t1=((r.x>0.?6.4:-6.4)-ax)/r.x, t2=((r.y>0.?9.2:0.)-wy)/r.y, t3=90./r.z;
        float t=min(t1,min(t2,t3)); vec3 h=o+r*t;
        vec3 c=vec3(1.,.60,.27)*(.16+.5*exp(-h.z/40.));
        if(t==t2&&r.y>0.) c+=vec3(1.,.78,.5)*1.8*step(.5,fract(h.z/7.))*smoothstep(1.,.6,abs(abs(h.x)-3.));
        if(t==t2&&r.y<0.) c*=.45;
        if(t==t1) c*=.8+.5*step(.5,fract(h.z/7.))*step(6.5,h.y);
        col=c*.9;
      }
    }
    if(kind>1.5&&kind<2.5) col=wall*(light*.8+vCol*.5*exp(-y/3.));
  }
  gl_FragColor=vec4(haze(col,vW,.94),1.);
}`;

/* ------------------------------------------------ thin bright sticks: the candle wicks */
const WICK_VS = COMMON + /* glsl */`
attribute vec3 iPos,iSize,iCol; varying vec3 vC,vW; varying float vY;
void main(){ vec3 c=iPos; float d=length(c-uCam); float w=max(iSize.x,d*uPx*1.25);
  vec3 p=c+position*vec3(w,iSize.y,w); vW=p; vY=position.y; vC=iCol*pow(iSize.x/w,.55);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
const WICK_FS = COMMON + /* glsl */`
varying vec3 vC,vW; varying float vY;
void main(){ vec3 c=vC*(.55+1.0*vY*vY)+.02; gl_FragColor=vec4(haze(c,vW,.72),1.); }`;

/* ------------------------------------------------ soft light dots (lamps, beacons, halos, traffic signals) */
const GLOW_VS = COMMON + /* glsl */`
attribute vec3 iPos,iCol; attribute vec4 iS; varying vec2 vQ; varying vec3 vC; varying float vT;
void main(){
  float d=length(iPos-uCam); float s=max(iS.x,iS.y*uPx*d); float k=1.;
  vec3 c=iCol;
  if(iS.z>.5&&iS.z<1.5) k=.25+.75*pow(.5+.5*sin(uTime*1.7+iS.w*6.28),3.);
  if(iS.z>1.5&&iS.z<2.5) k=smoothstep(60.,420.,d);
  if(iS.z>2.5) { float g=cos(6.28318*(uTime*${CAR_SPEED.toFixed(1)}/${(PITCH * 2).toFixed(1)}-iS.w));
    c=g>.25?vec3(.10,.95,.45):g>0.?vec3(1.,.6,.1):vec3(1.,.10,.05); k=smoothstep(900.,300.,d); }
  vC=c*k; vT=iS.z; vQ=position.xy*2.;
  vec4 v=viewMatrix*vec4(iPos,1.); v.xy+=position.xy*s*2.; v.z+=min(1.,d*.1);
  gl_Position=projectionMatrix*v;
  float a=.0011*d; vC*=exp(-a*(vT>1.5&&vT<2.5?.6:.9));
}`;
const GLOW_FS = COMMON + /* glsl */`
varying vec2 vQ; varying vec3 vC; varying float vT;
void main(){ float r=length(vQ); if(r>1.) discard; float e=1.-r;
  float g=(vT>1.5&&vT<2.5)?e*e*e*.16:e*e*.35+exp(-r*r*34.)*2.6;
  gl_FragColor=vec4(vC*g,1.); }`;

/* ------------------------------------------------ cars: the GPU moves them, so they cost the CPU nothing */
const CAR_MOVE = /* glsl */`
attribute vec4 iA; attribute vec4 iB;   // iA = axis, road centre, lane, direction   iB = start, length of road, middle, seed
uniform float uTravel;
void carPlace(out vec3 p, out vec3 f, out vec3 r){
  float s=mod(iB.x+iA.w*uTravel+.5*iB.y,iB.y)-.5*iB.y+iB.z;
  if(iA.x<.5){ p=vec3(iA.y+iA.z,0.,s); f=vec3(0.,0.,iA.w); r=vec3(-iA.w,0.,0.); }
  else { p=vec3(s,0.,iA.y+iA.z); f=vec3(iA.w,0.,0.); r=vec3(0.,0.,iA.w); }
}`;
const CAR_VS = COMMON + CAR_MOVE + /* glsl */`
varying vec3 vW,vN,vL; flat varying float vS;
void main(){ vec3 p,f,r; carPlace(p,f,r); vL=position; vS=iB.w;
  float tall=iB.w>.90?1.32:1.;
  vec3 w=p+r*position.x+vec3(0.,position.y*tall,0.)+f*position.z; vW=w; vN=normalize(r*normal.x+vec3(0.,normal.y,0.)+f*normal.z);
  if(length(p-uCam)>520.||iA.x<.5&&abs(iA.y)>1.&&p.z>578.) w=vec3(0.,-50.,0.);
  gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`;
const CAR_FS = COMMON + /* glsl */`
varying vec3 vW,vN,vL; flat varying float vS;
void main(){ vec3 rd=normalize(vW-uCam); vec3 N=normalize(vN); vec3 R=reflect(rd,N);
  float h=h11(vS*91.); vec3 paint=h<.45?vec3(.012):h<.65?vec3(.22,.21,.22):h<.8?vec3(.10,.012,.012):h<.9?vec3(.015,.03,.09):vec3(.30,.20,.03);
  bool cabin=vL.y>.99&&vL.y<1.34&&N.y<.88&&vL.z<1.0, side=abs(N.x)>.55||abs(vL.x)>.60&&N.y<.6&&abs(N.z)<.4;
  float pillar=side?min(abs(vL.z+.42),min(abs(vL.z+1.28),abs(vL.z-.62))):9.;                 // roof posts between the side windows
  bool glass=cabin&&pillar>.045; if(glass) paint=vec3(.002);
  float wd=min(length(vL.yz-vec2(.33,-1.35)),length(vL.yz-vec2(.33,1.38)));                    // distance to the nearest wheel centre
  bool low=abs(vL.x)>.62&&vL.y<.78; float rim=0.;
  if(low&&wd<.43) paint=vec3(0.); if(low&&wd<.21&&abs(vL.x)>.88) rim=.35+.65*step(.5,fract(atan(vL.y-.33,vL.z-(vL.z>0.?1.38:-1.35))*.796));
  if(side&&!cabin&&wd>.45){ float seam=min(abs(vL.z+.42),abs(vL.z-.62)); paint*=seam<.014?.15:1.; if(abs(vL.y-.80)<.018) paint*=1.8; }   // doors
  float fr=.06+.9*pow(clamp(1.-dot(-rd,N),0.,1.),4.);
  vec3 env=airColour(vec3(R.x,abs(R.y),R.z))+vec3(1.,.6,.3)*.7*exp(-abs(R.y-.18)*9.)*(.5+.5*sin(vW.z*.4+vW.x));
  vec3 c=(paint+.02)*(vec3(1.5,.85,.5)*(.3+.7*max(N.y,0.))+.15)+env*fr*(glass?1.1:low&&wd<.43?.05:.75)+vec3(.10,.085,.075)*rim;
  if(vL.z>2.05&&abs(vL.y-.64)<.085&&abs(abs(vL.x)-.60)<.20) c=vec3(2.4,2.2,1.9);
  if(vL.z<-2.02&&abs(vL.y-.78)<.055) c=vec3(1.9,.10,.05)*(abs(vL.x)>.44?1.:.28);
  if(vL.z<-2.05&&abs(vL.y-.55)<.07&&abs(vL.x)<.26) c=vec3(.20,.17,.13);                 // number plate
  if(vL.y<.30) c*=.3;
  gl_FragColor=vec4(haze(c,vW,1.),1.); }`;
const BEAM_VS = COMMON + CAR_MOVE + /* glsl */`
attribute float kind; varying vec2 vQ; varying vec3 vC; flat varying float vK;
void main(){ vec3 p,f,r; carPlace(p,f,r); float d=length(p-uCam); vec3 to=(uCam-p)/max(d,.01);
  float side=position.z; vQ=position.xy*2.; vK=kind; vec4 cp;
  float fade=exp(-d*.0006);
  if(abs(p.x)<30.&&p.z<-10.&&p.z>-76.) fade=0.;
  if(iA.x<.5&&abs(iA.y)>1.&&p.z>578.) fade=0.;        // only the avenue has a bridge       // hidden inside the hero tower's gateway
  if(kind<1.5){                                         // 0 head lamp, 1 tail lamp
    float face=dot(f,to)*(kind<.5?1.:-1.); float k=smoothstep(-.05,.45,face);
    vec3 c=p+r*side*.66+vec3(0.,kind<.5?.68:.80,0.)+f*(kind<.5?2.3:-2.3);
    float s=max(kind<.5?.62:.42, (kind<.5?4.0:3.6)*uPx*d);
    vec4 v=viewMatrix*vec4(c,1.); v.xy+=position.xy*2.*s; v.z+=.12; cp=projectionMatrix*v;
    vC=(kind<.5?vec3(1.,.86,.66)*1.5:vec3(1.,.07,.03)*1.5)*k*fade;
  } else if(kind<2.5){                                  // light thrown on the road
    vec3 c=p+vec3(0.,.05,0.)+f*(7.5+position.y*11.)+r*position.x*5.2;
    cp=projectionMatrix*viewMatrix*vec4(c,1.); vC=vec3(1.,.80,.55)*.20*fade*smoothstep(.015,.10,to.y)*smoothstep(420.,90.,d);
  } else {                                              // long wet reflection that points at the viewer
    float face=dot(f,to); bool hd=face>0.; vec3 g=normalize(vec3(to.x,0.,to.z)+1e-4); vec3 sd=vec3(-g.z,0.,g.x);
    float len=hd?9.:6.; vec3 c=p+f*(hd?2.3:-2.3)+r*side*.66+vec3(0.,.06,0.)+g*(len*.5+position.y*len)+sd*position.x*max(.8,3.*uPx*d);
    cp=projectionMatrix*viewMatrix*vec4(c,1.); vQ.y=position.y+.5;
    vC=(hd?vec3(1.,.84,.62)*.55:vec3(1.,.05,.025)*.75)*smoothstep(.25,.9,abs(face))*fade*smoothstep(.01,.05,to.y)*smoothstep(420.,60.,d);
  }
  if(kind>1.5) cp.z-=1e-5*cp.w;       // lie clearly on top of the road: otherwise card and road fight over far pixels (hard dashes)
  if(fade<=0.) cp=vec4(0.,0.,-9.,1.);
  gl_Position=cp; }`;
const BEAM_FS = COMMON + /* glsl */`
varying vec2 vQ; varying vec3 vC; flat varying float vK;
void main(){ float g;
  if(vK<1.5){ float r=length(vQ); if(r>1.) discard; g=exp(-r*r*16.)*2.+pow(1.-r,2.)*.32; }
  else if(vK<2.5){ float y=clamp(vQ.y*.5+.5,0.,1.), x=max(1.-abs(vQ.x),0.); g=x*x*smoothstep(0.,.25,y)*pow(1.-y,1.6)*2.; }
  else g=pow(max(1.-abs(vQ.x),0.),2.)*smoothstep(0.,.08,vQ.y)*pow(clamp(1.-vQ.y,0.,1.),1.7);
  gl_FragColor=vec4(vC*g,1.); }`;

/* ------------------------------------------------ ground: roads, paint, lamp light, wet reflections */
const GROUND_VS = COMMON + `varying vec3 vW; void main(){ vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const GROUND_FS = COMMON + /* glsl */`
varying vec3 vW; uniform sampler2D uLots; uniform vec4 uLotBox; 
float stripInt(float x,float a,float b){ return floor(x)*(b-a)+clamp(fract(x),a,b)-a; }
float strip(float x,float w,float a,float b){ w=max(w,1e-4); return clamp((stripInt(x+.5*w,a,b)-stripInt(x-.5*w,a,b))/w,0.,1.); }
float band(float x,float w,float a,float b){ w=max(w,1e-4); return clamp((min(x+.5*w,b)-max(x-.5*w,a))/w,0.,1.); }   // part of the pixel between a and b
float line(float d,float w,float px){ return (1.-smoothstep(w,w+px*1.3+.01,abs(d)))*min(1.,w*2.2/max(px,.001)); }
vec3 mirror(vec3 ro, vec3 r, float hw, float cx){            // what the wet road sees: the walls beside it
  float wallX=cx+sign(r.x)*(hw+${WALK.toFixed(1)}); float t=max((wallX-ro.x)/r.x,0.);
  float tz=(-12.-ro.z)/r.z; vec3 h; vec3 c=vec3(0.);
  if(hw>10.&&tz>0.&&tz<t&&ro.z>-12.){ h=ro+r*tz;            // the hero tower at the end of the avenue
    float ed=smoothstep(3.,0.,abs(abs(h.x)-23.)); c=step(h.y,300.)*(vec3(.95,.60,.28)*.30*vnoise(h.xy*vec2(.5,.16))+vec3(.2,.8,.34)*(ed*.5+.6*smoothstep(270.,300.,h.y)));
    if(h.y<10.) c+=vec3(1.,.62,.3)*.7*smoothstep(7.,5.,abs(abs(h.x)-8.));
    return c; }
  h=ro+r*t; vec2 uv=(vec2(h.x+sign(r.x)*12.,h.z)-uLotBox.xy)*uLotBox.zw; vec4 L=texture2D(uLots,uv);
  float H=L.a*256.; float y=h.y;
  float win=vnoise(vec2(h.z*.42,y*.10))*vnoise(vec2(h.z*.10,y*.05)+7.);
  c=(vec3(1.,.66,.34)*(win*1.1+1.1*exp(-y*.30)*smoothstep(.15,.75,vnoise(vec2(h.z*.15,3.))))+L.rgb*(.10+1.2*smoothstep(H*.80,H,y)))*step(y,H);
  return c*exp(-t*.006);
}
/* the river: a dark mirror. Small waves tilt the mirror, mostly up and down, which pulls lights into long streaks */
vec3 river(vec2 p, vec3 rd, float dist, float px){
  float calm=1.-smoothstep(.4,3.,px);
  float w1=vnoise(vec2(p.x*.10,p.y*.42)+uTime*vec2(.05,.35))-.5, w2=vnoise(vec2(p.x*.5,p.y*1.5)-uTime*vec2(.1,.5))-.5, w3=vnoise(vec2(p.x*.02,p.y*.05)+5.)-.5;
  vec3 N=normalize(vec3((w1*.020+w2*.02*calm),1.,w1*.085+w2*.10*calm+w3*.03));
  vec3 R=reflect(rd,N); R.y=abs(R.y)+.004;
  float fr=.04+.96*pow(clamp(1.-dot(-rd,N),0.,1.),4.);
  vec3 c=airColour(R)*.62;
  if(R.z<0.){
    vec3 o=vec3(p.x,0.,p.y);
    float t=(590.-o.z)/R.z; vec3 h=o+R*t;                          // lamps on the river walk
    float q=abs(fract(h.x/16.)-.5)*16.; c+=vec3(1.,.62,.30)*1.5*exp(-pow(abs(8.-q),1.5)*.9)*exp(-abs(h.y-5.)*.20);
    t=(556.-o.z)/R.z; h=o+R*t;                                      // first row of buildings
    vec4 L=texture2D(uLots,(vec2(h.x,552.)-uLotBox.xy)*uLotBox.zw); float H=L.a*256.;
    float col=vnoise(vec2(h.x*.33,h.y*.07)), on=step(h.y,H);
    c=mix(c,vec3(1.,.64,.30)*.95*smoothstep(.40,.95,col)+L.rgb*(.03+.9*smoothstep(H*.82,H,h.y)),on*.9);
    if(on<.5){ t=(60.-o.z)/R.z; h=o+R*t;                             // towers of downtown behind it
      float env=(210.*exp(-h.x*h.x/90000.)+60.)*(.45+.75*h11(floor(h.x/30.)+3.));
      c+=(vec3(1.,.66,.36)*.40*smoothstep(.35,.95,vnoise(vec2(h.x*.25,h.y*.05)+9.))+mix(vec3(.5,.05,.03),vec3(.06,.40,.15),step(.45,h11(floor(h.x/30.)+8.)))*smoothstep(env*.9,env,h.y))*step(h.y,env);
      t=(-20.-o.z)/R.z; h=o+R*t; float hx=abs(h.x);
      c+=step(hx,23.)*step(h.y,300.)*(vec3(1.,.68,.36)*.5*vnoise(vec2(h.x*.3,h.y*.06))+vec3(.085,.60,.215)*(smoothstep(20.5,23.,hx)*.8+1.6*smoothstep(285.,300.,h.y))); }
  } else { float t=(1012.-p.y)/R.z; vec3 h=vec3(p.x,0.,p.y)+R*t; c+=vec3(1.,.62,.32)*.5*smoothstep(.5,.95,vnoise(vec2(h.x*.2,h.y*.08)))*step(h.y,40.); }
  // warm light falls from the bridge
  c+=vec3(1.,.55,.25)*.10*exp(-abs(abs(p.x)-18.)*.06);
  return vec3(.007,.007,.017)+c*(fr*1.5+.10);
}
void main(){
  vec2 p=vW.xz; vec3 V=vW-uCam; float dist=length(V); vec3 rd=V/dist; 
  if(p.y>592.&&p.y<1010.&&abs(p.x)>18.){ float pw=max(fwidth(p.x),fwidth(p.y)); gl_FragColor=vec4(haze(river(p,rd,dist,pw),vW,.85),1.); return; }
  float px=max(fwidth(p.x),fwidth(p.y)); float det=1.-smoothstep(.25,1.1,px);
  vec2 j=floor(p/${PITCH.toFixed(1)}+.5), d=p-j*${PITCH.toFixed(1)}, ad=abs(d);
  float hwx=abs(j.x)<.5?${AVENUE.toFixed(1)}:${STREET.toFixed(1)}, hwz=${STREET.toFixed(1)};
  float bridge=step(592.,p.y)*step(p.y,1010.);
  float inX=step(ad.x,hwx), inZ=step(ad.y,hwz)*(1.-bridge), road=max(inX,inZ); if(bridge>.5) ad.y=50.;
  float walk=(1.-road)*max(step(ad.x,hwx+5.),step(ad.y,hwz+5.));
  // lamp light: one pool every 24 m on both sides
  vec2 lz=vec2(ad.x-hwx-.2, mod(p.y,24.)-12.), lx=vec2(ad.y-hwz-.2+bridge*99., mod(p.x,24.)-12.);
  float pool=exp(-dot(lz,lz)*.016)+exp(-dot(lx,lx)*.016);
  float far=smoothstep(2.,9.,px); pool=mix(pool,road*.55+walk*.45,far);
  float grain=mix(.5,vnoise(p*2.2)*.6+vnoise(p*9.)*.4,det);
  float damp=smoothstep(.30,.72,vnoise(p*.085+3.)*.65+vnoise(p*.31)*.35);
  vec3 lampC=vec3(1.,.64,.27);
  vec3 col=vec3(.010,.007,.016)+vec3(.020,.011,.022)*vnoise(p*.05);           // yards inside the blocks
  if(road>.5){
    col=vec3(.017,.015,.023)*(.6+.8*grain)+lampC*.27*pool*(.6+.6*grain);
    vec3 paint=vec3(.60,.52,.42)*(.13+.60*pool);
    float cross_=inX*inZ, mk=0.;
    if(cross_<.5){
      float a=inX>.5?d.x:d.y, s=inX>.5?p.y:p.x, hw=inX>.5?hwx:hwz, endd=inX>.5?ad.y-hwz:ad.x-hwx;
      vec2 fwp=max(fwidth(p),vec2(1e-4)); float pa=inX>.5?fwp.x:fwp.y, ps=inX>.5?fwp.y:fwp.x;   // pixel size across / along this road
      float dash=strip(s/9.,ps/9.,.55,1.);
      if(hw>10.){ mk=max(mk,(line(abs(a)-6.,.07,px)+line(abs(a)-9.6,.07,px))*dash); mk=max(mk,line(abs(a)-13.6,.06,px));
        float med=1.-smoothstep(1.55,1.6+px,abs(a));       // raised middle strip with small lights
        float keepm=step(8.,endd);
        col=mix(col,vec3(.030,.024,.024)*(1.+grain)+lampC*.05*pool,med*keepm);
        mk=max(mk,line(abs(a)-1.85,.06,px)*keepm);
      } else { mk=max(mk,line(a,.07,px)*dash*.9); mk=max(mk,line(abs(a)-7.6,.05,px)*.6); }
      float calm=smoothstep(420.,160.,dist);
      float zeb=band(endd,ps,1.2,4.6)*strip(a/1.3,pa/1.3,0.,.55); mk=max(mk*step(4.6,endd),zeb*calm);
      mk=max(mk,band(endd,ps,5.8,6.2)*calm);
      mk*=.55+.45*grain;
    }
    col=mix(col,paint,clamp(mk,0.,1.)*mix(.35,.8,det));
  } else if(walk>.5){
    float ed=min(abs(ad.x-hwx),abs(ad.y-hwz));
    vec2 tl=fract(p/1.5); float jn=step(.04,tl.x)*step(.04,tl.y);
    col=vec3(.030,.025,.032)*(.8+.4*grain)*mix(1.,.7+.3*jn,det)+lampC*.27*pool;
    col+=vec3(1.,.60,.30)*.15;                                                  // light from the shops
    col*=1.-.55*det*smoothstep(.28,.0,ed);
  }
  // wet film
  float wet=max(road,walk*.35);
  #ifdef WET
  if(wet>.01&&dist<700.){
    vec2 nn=(vec2(vnoise(p*1.7),vnoise(p*1.7+31.))-.5)*.055+(vec2(vnoise(p*13.),vnoise(p*13.+17.))-.5)*.05*det;
    vec3 N=normalize(vec3(nn.x,1.,nn.y)); vec3 R=reflect(rd,N); R.y=abs(R.y)+.01;
    float fr=.035+.85*pow(clamp(1.+rd.y,0.,1.),4.2);
    vec3 m;
    if(inX<.5&&bridge<.5&&ad.y-hwz<ad.x-hwx){ vec3 q=mirror(vec3(vW.z,0.,vW.x),vec3(R.z,R.y,R.x),hwz,j.y*${PITCH.toFixed(1)}); m=q*.7; if(abs(j.y)<.5) m*=.8; }
    else m=mirror(vW,R,hwx,j.x*${PITCH.toFixed(1)});
    m+=airColour(R)*.35;
    col+=m*fr*wet*(.30+.85*damp)*smoothstep(700.,420.,dist);
    col*=1.-.25*damp*road;
  }
  #endif
  // far away the traffic and lamps melt into a warm ribbon
  col+=lampC*(road*.56+walk*.22)*smoothstep(120.,520.,dist)*smoothstep(2300.,1100.,dist);
  gl_FragColor=vec4(haze(col,vW,1.),1.);
}`;

/* ------------------------------------------------ sky */
const SKY_VS = COMMON + `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`;
const SKY_FS = COMMON + /* glsl */`
varying vec3 vD;
void main(){ vec3 d=normalize(vD); vec3 c=airColour(vec3(d.x,max(d.y,0.),d.z));
  if(d.y>0.){
    vec2 q=d.xz/(d.y+.13); float drift=uTime*.004;              // thin clouds, lit from below by the city
    float n=vnoise(q*.9+drift)*.5+vnoise(q*2.1-drift+4.)*.28+vnoise(q*4.7+9.)*.14+vnoise(q*10.)*.08;
    float cl=smoothstep(.46,.80,n)*smoothstep(.02,.16,d.y)*smoothstep(.95,.25,d.y);
    c+=vec3(.20,.085,.155)*cl*(.35+1.1*exp(-d.y*4.));
    vec2 s=d.xz/(d.y+.35)*95.; vec2 i=floor(s); float h=h12(i); vec2 o=fract(s)-vec2(h12(i+3.),h12(i+8.))*.8-.1;
    c+=vec3(.85,.85,1.)*step(.968,h)*exp(-dot(o,o)*140.)*(h-.96)*24.*(1.-cl)*smoothstep(.16,.5,d.y);
  }
  gl_FragColor=vec4(c,1.); }`;

/* ------------------------------------------------ plain objects: lamp posts, roof things. vertex colour + own light */
const PROP_VS = COMMON + /* glsl */`
attribute vec3 color; attribute float glow; varying vec3 vW,vN,vC; varying float vG;
#ifdef INST
attribute vec4 iPlace; 
#endif
void main(){ vec3 p=position, n=normal;
#ifdef INST
  float c=cos(iPlace.w), s=sin(iPlace.w); p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z)+iPlace.xyz; n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);
#endif
  vW=p; vN=n; vC=color; vG=glow; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
const PROP_FS = COMMON + /* glsl */`
varying vec3 vW,vN,vC; varying float vG; uniform vec3 uLampA; uniform vec3 uLampB; uniform float uFall;
void main(){ vec3 N=normalize(vN); vec3 c;
  if(vG>.01) c=vC*vG;
  else { vec3 a=uLampA-vW, b=uLampB-vW; 
    vec3 l=vec3(.11,.075,.17)*(.7+.3*N.y)+vec3(.13,.05,.07)*max(0.,N.z*.6-N.x*.2);
    l+=vec3(1.,.60,.28)*1.9*max(0.,dot(normalize(a),N)*.6+.4)/(1.+dot(a,a)*(uFall>0.?uFall:.055));
    l+=vec3(.20,.80,.34)*.9*max(0.,dot(normalize(b),N)*.6+.4)/(1.+dot(b,b)*.03);
    c=vC*l*(.92+.16*vnoise(vec2(vW.x+vW.z,vW.y)*2.3)); }
  gl_FragColor=vec4(haze(c,vW,1.),1.); }`;

/* ------------------------------------------------ signs (real months, drawn on a small canvas) */
const SIGN_VS = COMMON + `varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const SIGN_FS = COMMON + `varying vec2 vU; varying vec3 vW; uniform sampler2D uMap; void main(){ vec4 t=texture2D(uMap,vU); vec3 c=t.rgb*t.rgb*1.9+vec3(.006); gl_FragColor=vec4(haze(c,vW,.95),1.); }`;

/* ------------------------------------------------ the few windows with somebody at home */
const LIFE_VS = COMMON + /* glsl */`
attribute vec4 iRect; attribute vec4 iAtlas; attribute vec4 iTint; varying vec2 vU; varying vec3 vW; flat varying vec4 vA,vTint; flat varying vec2 vSz;
void main(){ vU=uv; vA=iAtlas; vTint=iTint; vSz=iRect.zw; vW=vec3(iRect.x+position.x*iRect.z, iRect.y+position.y*iRect.w, ${(FRONT + 0.06).toFixed(2)}); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`;
const LIFE_FS = COMMON + /* glsl */`
varying vec2 vU; varying vec3 vW; flat varying vec4 vA,vTint; flat varying vec2 vSz; uniform sampler2D uMap;
void main(){ vec3 rd=normalize(vW-uCam); vec3 r=vec3(rd.x<0.?min(rd.x,-1e-4):max(rd.x,1e-4),rd.y<0.?min(rd.y,-1e-4):max(rd.y,1e-4),max(-rd.z,.05)); vec2 p=vU*vSz; float D=4.2;
  float tx=((r.x>0.?vSz.x:0.)-p.x)/r.x, ty=((r.y>0.?vSz.y:0.)-p.y)/r.y, tz=D/r.z; float t=min(tx,min(ty,tz));
  vec3 h=vec3(p,0.)+r*t; vec3 wall=vTint.rgb; vec3 c;
  vec3 L=h-vec3(vSz.x*.5,vSz.y*.93,2.); float fall=1./(1.+.16*dot(L*vec3(3.6/vSz.x,1.,1.),L*vec3(3.6/vSz.x,1.,1.)));
  if(t==tz) c=wall; else if(t==ty) c=r.y>0.?wall*1.15:vec3(.30,.15,.07); else c=wall*.72;
  c*=.18+1.25*fall;
  // the people stand 2 m behind the glass
  float t2=.75/r.z; vec2 q=(p+r.xy*t2)/vSz; if(t2<t&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ vec4 s=texture2D(uMap,vA.xy+q*vA.zw); c=mix(c,s.rgb/max(s.a,.01)*1.25,s.a); }
  vec2 e=min(vU,1.-vU)*vSz; float px=dist_px(); float b=min(e.x,e.y);
  float n=floor(vSz.x/3.8+.5); float mx=abs(fract(vU.x*n)-.5); mx=(.5-mx)*vSz.x/n; if(n<1.5) mx=9.;
  float fr=1.-smoothstep(.09,.09+px*1.5,min(b,mx));
  c=mix(c*(1.-.3*smoothstep(.3,.1,b)),vec3(.022,.017,.022),fr);
  gl_FragColor=vec4(haze(c*vTint.a,vW,.94),1.); }`.replace('void main(){ vec3 rd', 'float dist_px(){ return length(vW-uCam)*uPx; }\nvoid main(){ vec3 rd');

/* ------------------------------------------------ the room behind the big window */
const ROOM_VS = COMMON + `attribute float shade; varying vec2 vU; varying float vS; varying vec3 vW; void main(){ vU=uv; vS=shade; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
/* the last line undoes the final "film" curve, so that the room picture keeps its exact colours */
const ROOM_FS = COMMON + `varying vec2 vU; varying float vS; varying vec3 vW; uniform sampler2D uMap; uniform float uOut; void main(){ vec3 t=texture2D(uMap,vU).rgb; t=t*vS*(1.+uOut*1.1)+vec3(.34,.20,.10)*uOut*(1.-vS)*.8+vec3(.035,.022,.03)*uOut; gl_FragColor=vec4(-log(1.-min(t,.992)),1.); }`;

/* ------------------------------------------------ glow passes */
const QUAD_VS = `varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const DOWN_FS = `precision highp float; varying vec2 vU; uniform sampler2D uMap; uniform vec2 uTexel; uniform float uFirst;
vec3 tap(vec2 o){ vec3 c=min(texture2D(uMap,vU+o*uTexel).rgb,vec3(8.)); if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.22,1.15,l); c/=1.+.35*l; } return c; }
void main(){ vec3 c=tap(vec2(-1.,-1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,1.))+tap(vec2(1.,1.)); c=c*.125+tap(vec2(0.))*.5; gl_FragColor=vec4(c,1.); }`;
const UP_FS = `precision highp float; varying vec2 vU; uniform sampler2D uMap; uniform vec2 uTexel; uniform float uGain;
void main(){ vec2 t=uTexel; vec3 c=texture2D(uMap,vU).rgb*4.;
 c+=(texture2D(uMap,vU+vec2(t.x,0.)).rgb+texture2D(uMap,vU-vec2(t.x,0.)).rgb+texture2D(uMap,vU+vec2(0.,t.y)).rgb+texture2D(uMap,vU-vec2(0.,t.y)).rgb)*2.;
 c+=texture2D(uMap,vU+t).rgb+texture2D(uMap,vU-t).rgb+texture2D(uMap,vU+vec2(t.x,-t.y)).rgb+texture2D(uMap,vU+vec2(-t.x,t.y)).rgb;
 gl_FragColor=vec4(c/16.*uGain,1.); }`;
const FINAL_FS = `precision highp float; varying vec2 vU; uniform sampler2D uMap,uBloom; uniform float uBloomK,uLook,uSeed; uniform vec4 uCalm;   // x ride calm, y roof calm, z extra brightness
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec3 c=texture2D(uMap,vU).rgb; c+=texture2D(uBloom,vU).rgb*uBloomK;
  vec2 q=vU-.5; c*=1.-uLook*dot(q,q)*.75;                                        // darker corners
  c*=1.-uCalm.x*smoothstep(.55,.0,vU.y)*smoothstep(1.05,.15,vU.x);              // calm area for the headline (ride)
  c*=1.-uCalm.y*smoothstep(.70,.05,vU.x);                                        // calm left half (roof)
  c=1.-exp(-c*(1.+uCalm.z)); 
  c=mix(c,c*c*(3.-2.*c),.22*uLook);
  c+=(h12(gl_FragCoord.xy+uSeed)-.5)*.014*uLook+(h12(gl_FragCoord.yx+uSeed+7.)-.5)/255.;
  gl_FragColor=vec4(c,1.); }`;

/* ------------------------------------------------ small helper: glue simple shapes into one mesh */
class Glue {
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; }
  add(geo, x, y, z, color, glow = 0, rot) {
    const m = new THREE.Matrix4();
    if (rot) m.makeRotationFromEuler(new THREE.Euler(...rot));
    m.setPosition(x, y, z);
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let i = 0; i < P.length; i++) { this.p.push(P[i]); this.n.push(N[i]); }
    for (let i = 0; i < P.length / 3; i++) { this.c.push(...color); this.g.push(glow); }
    return this;
  }
  box(w, h, d, x, y, z, color, glow, rot) { return this.add(new THREE.BoxGeometry(w, h, d), x, y + h / 2, z, color, glow, rot); }
  geometry() {
    const g = new THREE.BufferGeometry();
    const set = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s));
    set('position', this.p, 3); set('normal', this.n, 3); set('color', this.c, 3); set('glow', this.g, 1);
    return g;
  }
}

/* ================================================================ the city */
export function createCity(canvas, { months, room, still = false, small = false, onLost, onRestored }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  renderer.info.autoReset = false;
  renderer.autoClear = false;
  const gl = renderer.getContext();
  const canHalf = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.5, 5200);
  const trash = [];                                       // things to free in dispose()
  const keep = (x) => { trash.push(x); return x; };

  // values that every shader can read
  const U = {
    uCam: { value: new THREE.Vector3() }, uTime: { value: 14 }, uPx: { value: 0.001 }, uTravel: { value: 0 },
    uTog: { value: Array.from({ length: 16 }, () => new THREE.Vector4(-1, 0, 0, 0)) }, uTogN: { value: 0 },
  };
  const material = (vs, fs, uniforms = {}, opt = {}) => keep(new THREE.ShaderMaterial({
    vertexShader: vs, fragmentShader: fs, uniforms: { ...U, ...uniforms }, toneMapped: false, ...opt }));
  const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const addMesh = (geo, mat, order = 0) => {
    const m = new THREE.Mesh(keep(geo), mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; scene.add(m); return m;
  };
  const instanced = (base, attrs, count) => {
    const g = new THREE.InstancedBufferGeometry(); g.index = base.index;
    for (const k of ['position', 'normal', 'uv', 'kind']) if (base.attributes[k]) g.setAttribute(k, base.attributes[k]);
    for (const [k, [arr, size]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(arr), size));
    g.instanceCount = count; return g;
  };

  /* ---------------------------------------------- 1. layout */
  const info = months.map((m, i) => ({ i, month: m[0], open: m[1], high: m[2], low: m[3], close: m[4], change: (m[4] / m[1] - 1) * 100, up: m[4] >= m[1] }));
  const lo = Math.min(...info.map(m => m.close)), hi = Math.max(...info.map(m => m.close));
  for (const m of info) {
    const level = (m.close - lo) / (hi - lo), move = Math.min(1, Math.abs(m.change) / 6);
    m.h = 34 + 74 * Math.pow(level, 1.25) + 104 * Math.pow(move, 0.9);         // body: price level + size of the move
    const body = Math.abs(m.close - m.open) + 0.004, wick = m.high - Math.max(m.close, m.open);
    m.wick = 7 + 34 * Math.min(1, wick / (body + 0.02));                         // antenna: how far the price went above
  }
  const heroMonth = info.filter(m => m.up).sort((a, b) => b.change - a.change)[0];
  const others = info.filter(m => m !== heroMonth);

  const R = rng(20081);
  const lots = [];
  for (let j = -7; j <= 6; j++) for (let k = -9; k <= 5; k++) {
    // a block lies between road j and j+1, and between road k and k+1
    const x0 = j * PITCH + (j === 0 ? AVENUE : STREET) + WALK, x1 = (j + 1) * PITCH - (j === -1 ? AVENUE : STREET) - WALK;
    const z0 = k * PITCH + STREET + WALK, z1 = (k + 1) * PITCH - STREET - WALK;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hw = (x1 - x0) / 2, hd = (z1 - z0) / 2;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = cx + sx * hw / 2, z = cz + sz * hd / 2;
      if (k === -1 && Math.abs(x) < 46) continue;                                 // leave a plaza round the hero tower
      lots.push({ x, z, sx, sz, w: hw - 2.2, d: hd - 2.2, street: Math.abs(x) < 48 });
    }
  }
  // the 229 lots nearest to the ride get one month each; further out the same months repeat
  const toPath = l => Math.hypot(Math.max(0, Math.abs(l.x) - 30), Math.max(0, -60 - l.z, l.z - 560) * 1.2);
  lots.sort((a, b) => toPath(a) - toPath(b));
  for (let s = 0; s < lots.length; s += others.length) {
    const batch = lots.slice(s, s + others.length);
    const pool = [...others].sort((a, b) => a.h - b.h).slice();
    if (batch.length < pool.length) { for (let i = pool.length - 1; i > 0; i--) { const q = Math.floor(R() * (i + 1)); [pool[i], pool[q]] = [pool[q], pool[i]]; } pool.length = batch.length; pool.sort((a, b) => a.h - b.h); }
    // downtown is round the hero tower: tall months go there, with enough chance to keep the skyline uneven
    for (const l of batch) {
      const r = Math.hypot(l.x * 1.15, l.z + 60);
      l.want = Math.exp(-Math.pow(r / 330, 2)) + 0.25 * Math.exp(-Math.pow((l.x + 420) / 130, 2) - Math.pow((l.z + 150) / 200, 2)) + R() * 0.42;
      if (l.street && l.z > 150) l.want -= 0.30;
    }
    batch.sort((a, b) => a.want - b.want).forEach((l, i) => { l.m = pool[i]; });
  }

  const boxes = [], wicks = [], glows = [], buildings = [];
  const box = (x, y, z, w, h, d, c, seed, style, kind, crown, dim = 1) => boxes.push({ x, y, z, w, h, d, c: c.map(v => v * dim), seed, style, kind, crown });
  const glow = (x, y, z, c, size, minPx, type = 0, phase = 0) => glows.push([x, y, z, ...c, size, minPx, type, phase]);

  for (const l of lots) {
    const m = l.m, c = m.up ? GREEN : RED, seed = R() * 0.98 + 0.01;
    const centre = Math.exp(-Math.pow(Math.hypot(l.x, l.z + 60) / 420, 2));
    let h = Math.min(236, m.h * (0.62 + 0.72 * centre));
    if (l.street && l.z > 150) h = Math.min(h, 120);                              // keep the hero tower in view
    const st = R(); const style = st < 0.24 ? 0 : st < 0.46 ? 1 : st < 0.66 ? 2 : st < 0.84 ? 3 : 4;
    let w = l.w * (0.56 + 0.36 * R()), d = l.d * (0.60 + 0.34 * R());
    // stand at the pavement edge, like a real street wall
    let x = l.x + l.sx * (l.w - w) / 2, z = l.z + l.sz * (l.d - d) / 2;
    const crown = clamp(h * 0.055, 2.6, 8.5), shape = R();
    let tx = x, tz = z, tw = w, td = d;                                             // the top part
    if (h > 60 && shape < 0.34) {                                                  // stepped tower
      const cut = h * (0.5 + 0.2 * R()); tw = w * 0.74; td = d * 0.74;
      box(x, 0, z, w, cut, d, c, seed, style, 1, 0, 0.5);
      if (h > 125) { const c2 = cut + (h - cut) * 0.62; box(x, cut, z, tw, c2 - cut, td, c, seed + .003, style, 1, 0, .5); tw *= 0.74; td *= 0.74; box(x, c2, z, tw, h - c2, td, c, seed, style, 0, crown); }
      else box(x, cut, z, tw, h - cut, td, c, seed, style, 0, crown);
    } else if (h > 50 && shape < 0.6) {                                            // slim tower on a wide base
      const base = 9 + R() * 9; tw = w * (0.66 + 0.14 * R()); td = d * (0.66 + 0.14 * R());
      tx = x + l.sx * (w - tw) * 0.5 * (R() < .5 ? 1 : 0); 
      box(x, 0, z, w, base, d, c, seed + .005, 1, 1, 0, 0.6);
      box(tx, base, tz, tw, h - base, td, c, seed, style, 0, crown);
    } else if (h > 70 && shape < 0.76) {                                           // two slabs side by side
      const a = w * 0.56; tx = x - w / 2 + a / 2; tw = a;
      box(tx, 0, z, a, h, d, c, seed, style, 0, crown);
      box(x + w / 2 - (w - a) / 2, 0, z, w - a, h * (0.72 + 0.14 * R()), d * 0.86, c, seed + .007, style, 1, 0, .6);
    } else box(x, 0, z, w, h, d, c, seed, style, 0, crown);                        // plain candle
    // machines on the roof
    const k = 0.3 + 0.25 * R(); box(tx + tw * 0.12 * (R() - .5), h, tz + td * 0.15 * (R() - .5), tw * k, 2.4 + 3 * R(), td * k, c, seed, 0, 2, 0);
    wicks.push([tx, h, tz, 0.30 + 0.22 * centre, m.wick, ...c]);
    if (m.wick > 20 || h > 110) glow(tx, h + m.wick, tz, [1, .10, .05], 1.3, 4.5, 1, R());
    if (h > 110) glow(tx, h - crown * 0.3, tz, c, 20 + h * 0.22, 0, 2);
    buildings.push({ x, z, w, d, h, m, tx, tz, tw, td });
  }
  // far city: low dark boxes out to the horizon, so that the lights never just stop
  const farCount = small ? 560 : 820;
  for (let i = 0; i < farCount; i++) {
    const a = R() * Math.PI * 2, r = 1000 + 1500 * Math.pow(R(), 0.8), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x) < 690 && z > -880 && z < 1030 || z > RIVER[0] - 10 && z < RIVER[1] + 16) continue;
    const m = others[Math.floor(R() * others.length)], c = m.up ? GREEN : RED, w = 26 + 26 * R();
    const cluster = Math.pow(Math.max(0, Math.sin(a * 5 + 1.2)), 3); const h = m.h * (0.35 + 0.75 * cluster);
    box(x, 0, z, w, h, 24 + 20 * R(), c, R(), Math.floor(R() * 5), 0, 3);
    if (h > 90) wicks.push([x, h, z, .6, m.wick, ...c]);
  }

  for (let x = -900; x < 900; x += 44) for (let n = 0; n < 2; n++) {        // the south bank of the river
    if (Math.abs(x) < 40) continue; const m = others[Math.floor(R() * others.length)], c = m.up ? GREEN : RED, h = m.h * (.3 + .4 * R());
    box(x + R() * 8, 0, RIVER[1] + 34 + n * 50 + R() * 8, 24 + 10 * R(), h, 28, c, R(), Math.floor(R() * 5), 0, 3);
  }

  // the hero tower
  const hc = GREEN;
  box(HERO.x, 0, HERO.z, 58, HERO.base, 62, hc, 0.5, 2, 4, 0);
  box(HERO.x, HERO.base, HERO.z, HERO.w, HERO.h - HERO.base, HERO.d, hc, 0.613, 2, 3, 15);
  buildings.push({ x: HERO.x, z: HERO.z, w: HERO.w, d: HERO.d, h: HERO.h, m: heroMonth, hero: true, tx: 0, tz: HERO.z, tw: HERO.w, td: HERO.d });
  wicks.push([0, HERO.h + 14, HERO.z, 0.9, 74, ...hc]);
  glow(0, HERO.h + 88, HERO.z, [1, .14, .07], 3.4, 7, 1, .2);
  glow(0, HERO.h - 2, HERO.z, hc, 105, 0, 2);

  boxes.sort((a, b) => b.z - a.z);                         // near ones first: hidden pixels are then skipped
  const unit = new THREE.BoxGeometry(1, 1, 1); unit.translate(0, .5, 0);
  const col = (list, f) => list.flatMap(f);
  const defines = small ? { ROOMS: 1 } : { ROOMS: 1, WET: 1 };
  const buildMat = material(BUILD_VS, BUILD_FS, { uRoom: { value: new THREE.Vector4(0, ROOM_Y, ROOM_W / 2, ROOM_H / 2) } }, { defines });
  addMesh(instanced(unit, {
    iPos: [col(boxes, b => [b.x, b.y, b.z]), 3], iSize: [col(boxes, b => [b.w, b.h, b.d]), 3], iCol: [col(boxes, b => b.c), 3],
    iInfo: [col(boxes, b => [b.seed, b.style, b.kind, b.crown]), 4], iRoot: [boxes.map(b => b.y), 1],
  }, boxes.length), buildMat, 1);
  addMesh(instanced(unit, { iPos: [col(wicks, w => w.slice(0, 3)), 3], iSize: [col(wicks, w => [w[3], w[4], w[3]]), 3], iCol: [col(wicks, w => w.slice(5)), 3] }, wicks.length),
    material(WICK_VS, WICK_FS), 2);

  /* ground, with a tiny picture that tells the wet road which building stands where */
  const TW = 28, TH = 30, lotPix = new Uint8Array(TW * TH * 4), bx = -7 * PITCH, bz = -9 * PITCH;
  for (const b of buildings) {
    const i = Math.floor((b.x - bx) / 48), k = Math.floor((b.z - bz) / 48); if (i < 0 || k < 0 || i >= TW || k >= TH || b.hero) continue;
    const c = b.m.up ? GREEN : RED; lotPix.set([c[0] * 255, c[1] * 255, c[2] * 255, Math.min(255, b.h)], (k * TW + i) * 4);
  }
  const lotTex = keep(new THREE.DataTexture(lotPix, TW, TH)); lotTex.needsUpdate = true;
  const groundGeo = new THREE.PlaneGeometry(6400, 6400, 1, 1); groundGeo.rotateX(-Math.PI / 2);
  addMesh(groundGeo, material(GROUND_VS, GROUND_FS, { uLots: { value: lotTex }, uLotBox: { value: new THREE.Vector4(bx, bz, 1 / (TW * 48), 1 / (TH * 48)) } }, { defines }), 3);
  addMesh(new THREE.BoxGeometry(2, 2, 2), material(SKY_VS, SKY_FS, {}, { side: THREE.BackSide, depthFunc: THREE.LessEqualDepth, depthWrite: false }), 4);

  /* street lamps (posts only where the ride can see them) */
  const post = new Glue();
  const poleG = new THREE.CylinderGeometry(.07, .12, 8.4, 6);
  post.add(poleG, 0, 4.2, 0, [.16, .13, .15]).box(.10, .10, 2.5, 0, 8.3, 1.1, [.16, .13, .15]).box(.34, .10, .8, 0, 8.22, 2.2, [1, .70, .38], 2.4).box(.5, .5, .5, 0, 0, 0, [.12, .10, .12]);
  const postGeo = post.geometry(), places = [];
  for (let z = -300; z < 1000; z += 24) for (const s of [-1, 1]) {
    const zz = z + 12; const dz = Math.abs(zz - Math.round(zz / PITCH) * PITCH); if (dz < STREET + 1 || (zz < -5 && zz > -92)) continue;
    places.push([s * (AVENUE + 1.2), 0, zz, s > 0 ? -Math.PI / 2 : Math.PI / 2]); glow(s * (AVENUE - 1), 8.1, zz, [1, .64, .30], 1.9, 7);
  }
  const lampStep = small ? 48 : 24;
  for (let j = -6; j <= 6; j++) for (let z = -780; z < 570; z += lampStep) { if (!j) continue; glow(j * PITCH + STREET * (Math.round(z / 24) % 2 ? .8 : -.8), 8, z + 12, [.95, .50, .20], 1.5, 5); }
  for (let k = -8; k <= 6; k++) for (let x = -640; x < 640; x += lampStep) { if (Math.abs(x + 12) < 20) continue; glow(x + 12, 8, k * PITCH + STREET * (Math.round(x / 24) % 2 ? .8 : -.8), [.95, .50, .20], 1.5, 5); }
  for (let x = -640; x <= 640; x += 16) if (Math.abs(x) > 20) glow(x + 8, 4.6, RIVER[0] - 2, [1.2, .74, .36], 1.6, 9.5);   // river walk
  // traffic signals on the avenue. Their colours come from the same clock as the cars
  const sig = new Glue(); sig.add(new THREE.CylinderGeometry(.08, .1, 6, 6), 0, 3, 0, [.13, .11, .13]).box(.1, .1, 4.4, 0, 5.9, 2.1, [.13, .11, .13]).box(.42, 1.1, .36, 0, 5.2, 4.1, [.05, .045, .05]);
  const sigGeo = sig.geometry(), sigPlaces = [];
  for (let k = 0; k <= 6; k++) for (const s of [-1, 1]) {
    const z = k * PITCH - s * (STREET + 1.2), x = s * (AVENUE + 1);
    sigPlaces.push([x, 0, z, s > 0 ? -Math.PI / 2 : Math.PI / 2]); glow(x - s * 4.1, 5.7, z + .25, [1, 1, 1], .85, 1.3, 3, k / 2);
  }
  const PU = { uLampA: { value: new THREE.Vector3(0, -999, 0) }, uLampB: { value: new THREE.Vector3(0, -999, 0) } };
  const propInst = material(PROP_VS, PROP_FS, PU, { defines: { INST: 1 } });
  for (const [g, pl] of [[postGeo, places], [sigGeo, sigPlaces]]) {
    const ig = instanced(g, { iPlace: [pl.flat(), 4] }, pl.length); ig.setAttribute('color', g.attributes.color); ig.setAttribute('glow', g.attributes.glow); addMesh(ig, propInst, 2);
  }

  /* a hanging bridge that carries the avenue over the river */
  {
    const g = new Glue(), steel = [.46, .40, .44], T = [650, 910], top = 74, low = 11;
    const cable = z => z < T[0] ? mix(3, top, Math.pow((z - RIVER[0] + 6) / (T[0] - RIVER[0] + 6), 1.25)) : z > T[1] ? mix(3, top, Math.pow((RIVER[1] + 6 - z) / (RIVER[1] + 6 - T[1]), 1.25)) : low + (top - low) * Math.pow((z - 780) / 130, 2);
    for (const z of T) {
      for (const s of [-1, 1]) g.box(2.1, top + 1, 3.6, s * 19, 0, z, steel).box(3.4, 1.2, 5, s * 19, top + 1, z, steel).box(3.2, 5, 5, s * 19, 0, z, steel);
      for (const y of [top - 4, 22]) g.box(36, 2.2, 2., 0, y, z, steel);
      for (const s of [-1, 1]) glow(s * 19, top + 3.4, z, [1, .10, .05], 1.5, 5, 1, .5 + s * .1);
    }
    for (const s of [-1, 1]) {
      g.box(.5, 1.1, RIVER[1] - RIVER[0], s * 17.7, 0, (RIVER[0] + RIVER[1]) / 2, steel);
      for (let z = RIVER[0] + 2; z < RIVER[1]; z += 6.5) { const y = cable(z), y2 = cable(z + 6.5);
        if (Math.abs(z - T[0]) > 3 && Math.abs(z - T[1]) > 3) g.box(.09, y, .09, s * 19, 0, z, steel);
        const L = Math.hypot(6.5, y2 - y); g.box(.34, .34, L, s * 19, (y + y2) / 2 - .17, z + 3.25, steel, 0, [-Math.atan2(y2 - y, 6.5), 0, 0]);
        glow(s * 19, y + .4, z, [1.1, .78, .44], .8, 5.5); }
    }
    addMesh(g.geometry(), material(PROP_VS, PROP_FS, { uLampA: { value: new THREE.Vector3(0, 16, 676) }, uLampB: { value: new THREE.Vector3(0, -999, 0) }, uFall: { value: .0012 } }), 2);
  }

  /* ---------------------------------------------- cars
     Every car drives at one speed, in groups with gaps. The groups on crossing roads are
     shifted by half a turn, so a group always meets a gap ("green wave") and nobody crashes. */
  const cars = [], want = small ? 330 : 1500, period = PITCH * 2;
  const lane = (axis, j, offs, half, mid, fill) => {
    const len = Math.round(half * 2 / period) * period;
    const shift = (axis ? j + 1 : j) * PITCH;
    for (const o of offs) for (const dir of [-1, 1]) for (let s = 0; s < len; s += period) for (let a = -32; a <= 32; a += 8.2) {
      if (R() > fill) continue;
      // keep right: going towards -z means being on the +x side
      cars.push([axis, j * PITCH, axis ? dir * o : -dir * o, dir, s + shift + a + (R() - .5) * 2.4, len, mid, R()]);
    }
  };
  lane(0, 0, [4.2, 7.8, 11.4], 960, 192, small ? .36 : .74);
  const fillRest = (want - cars.length) / 7600;
  for (let j = -6; j <= 6; j++) if (j) lane(0, j, [2.3, 5.6], 960, 96, fillRest * (Math.abs(j) < 3 ? 1.7 : 1));
  for (let k = -8; k <= 6; k++) lane(1, k, [2.3, 5.6], 672, 0, fillRest * (k > -2 ? 1.9 : 1));
  // wrapping point: iB.z is the middle of the road, so the start must be measured from there
  const carA = cars.flatMap(c => c.slice(0, 4)), carB = cars.flatMap(c => [c[4] - c[6], c[5], c[6], c[7]]);
  const body = new THREE.Shape(); body.moveTo(-2.1, .30); body.lineTo(2.1, .30); body.quadraticCurveTo(2.26, .5, 2.16, .74); body.quadraticCurveTo(1.7, .92, 1.0, .96); body.quadraticCurveTo(.55, 1.30, .12, 1.39); body.quadraticCurveTo(-.55, 1.49, -1.10, 1.33); body.quadraticCurveTo(-1.5, 1.16, -1.82, 1.01); body.quadraticCurveTo(-2.22, .95, -2.16, .6); body.closePath();
  const carGlue = new Glue(), shell = new THREE.ExtrudeGeometry(body, { depth: 1.62, bevelEnabled: true, bevelThickness: .09, bevelSize: .05, bevelSegments: 1, curveSegments: 3 });
  shell.translate(0, 0, -.81); shell.rotateY(-Math.PI / 2);                           // now +z is the front
  { const P = shell.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getZ(i); P.setX(i, P.getX(i) * (y > .97 ? mix(1, .76, (y - .97) / .45) : 1) * (Math.abs(z) > 1.9 ? .93 : 1)); } shell.computeVertexNormals(); }
  carGlue.add(shell, 0, 0, 0, [0, 0, 0]);
  const wheel = new THREE.CylinderGeometry(.33, .33, .22, 10); for (const x of [-.80, .80]) for (const z of [-1.35, 1.38]) carGlue.add(wheel, x, .33, z, [0, 0, 0], 0, [0, 0, Math.PI / 2]);
  const carGeo = carGlue.geometry();
  const nearCars = cars.filter(c => c[0] ? c[1] >= -PITCH : Math.abs(c[1]) <= PITCH);
  addMesh(instanced(carGeo, { iA: [nearCars.flatMap(c => c.slice(0, 4)), 4], iB: [nearCars.flatMap(c => [c[4] - c[6], c[5], c[6], c[7]]), 4] }, nearCars.length), material(CAR_VS, CAR_FS, {}, { side: THREE.DoubleSide }), 2);
  { // 7 little cards per car: 2 head lamps, 2 tail lamps, 1 beam on the road, 2 wet streaks
    const P = [], K = [], I = []; const cards = small ? [[0, -1], [0, 1], [1, -1], [1, 1], [2, 0]] : [[0, -1], [0, 1], [1, -1], [1, 1], [2, 0], [3, -1], [3, 1]];
    cards.forEach(([k, s], i) => { for (const [x, y] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) { P.push(x, y, s); K.push(k); } I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(K), 1)); g.setIndex(I);
    addMesh(instanced(g, { iA: [carA, 4], iB: [carB, 4] }, cars.length), material(BEAM_VS, BEAM_FS, {}, { ...ADD, side: THREE.DoubleSide }), 10);
  }

  /* ---------------------------------------------- signs with real months */
  const signCanvas = document.createElement('canvas'); signCanvas.width = 1024; signCanvas.height = 1024;
  {
    const c = signCanvas.getContext('2d'); c.fillStyle = '#050307'; c.fillRect(0, 0, 1024, 1024);
    const front = buildings.filter(b => !b.hero && Math.abs(b.x) < 48 && b.z > 10 && b.z < 560).sort((a, b) => b.z - a.z);
    const P = [], UV = [], I = []; let n = 0;
    const quad = (pts, u0, v0, u1, v1) => { const s = P.length / 3; pts.forEach(p => P.push(...p)); UV.push(u0, v0, u1, v0, u1, v1, u0, v1); I.push(s, s + 1, s + 2, s, s + 2, s + 3); };
    const names = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const label = m => `${names[+m.month.slice(5) - 1]} ${m.month.slice(0, 4)}`;
    const pct = m => `${m.change >= 0 ? '+' : '−'}${Math.abs(m.change).toFixed(1)}%`;
    for (const b of front) {
      if (n >= 24 || (b.z / 48 | 0) % 2 === (b.x > 0 ? 0 : 1)) continue;
      const cx = (n % 12) * 84, cy = Math.floor(n / 12) * 400, ink = b.m.up ? '#63f08f' : '#ff5a3c';
      c.save(); c.translate(cx, cy); c.fillStyle = '#0a060c'; c.fillRect(2, 2, 80, 396); c.strokeStyle = ink; c.lineWidth = 4; c.strokeRect(6, 6, 72, 388);
      c.translate(42, 200); c.rotate(Math.PI / 2); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '700 40px "Arial Narrow", Arial, sans-serif'; c.fillStyle = '#ffe0a8'; c.fillText(label(b.m), -72, 2); c.fillStyle = ink; c.fillText(pct(b.m), 118, 2); c.restore();
      const s = Math.sign(b.x), xa = s * 19.9, xb = s * 17.4, z = b.z - 6 + 9 * R(), y0 = 8 + 3 * R(), y1 = y0 + 11.9;
      const l = Math.min(xa, xb), r = Math.max(xa, xb);
      quad([[l, y0, z], [r, y0, z], [r, y1, z], [l, y1, z]], cx / 1024, 1 - (cy + 400) / 1024, (cx + 84) / 1024, 1 - cy / 1024);
      n++;
    }
    // name plate of the hero tower, above its gateways
    c.fillStyle = '#060408'; c.fillRect(0, 820, 1024, 120); c.font = '700 84px "Arial Narrow", Arial, sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'left';
    const a = label(heroMonth), b = pct(heroMonth); const wa = c.measureText(a + '  ').width, wb = c.measureText(b).width; let x = 512 - (wa + wb) / 2;
    c.fillStyle = '#ffe0a8'; c.fillText(a, x, 884); c.fillStyle = '#63f08f'; c.fillText(b, x + wa, 884);
    const pz = HERO.z + 31.2; quad([[-16, 14.4, pz], [16, 14.4, pz], [16, 18.15, pz], [-16, 18.15, pz]], 0, 1 - 940 / 1024, 1, 1 - 820 / 1024);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(UV), 2)); g.setIndex(I);
    const t = keep(new THREE.CanvasTexture(signCanvas)); t.anisotropy = 4;
    addMesh(g, material(SIGN_VS, SIGN_FS, { uMap: { value: t } }, { side: THREE.DoubleSide }), 2);
  }

  /* ---------------------------------------------- life in some hero windows */
  const lifeCanvas = document.createElement('canvas'); lifeCanvas.width = 1024; lifeCanvas.height = 768;
  const L2 = lifeCanvas.getContext('2d');
  const lifeTex = keep(new THREE.CanvasTexture(lifeCanvas)); lifeTex.premultiplyAlpha = true;
  const DARK = '#150a12';
  const person = (c, x, y, s, o = {}) => {                 // a simple standing person, feet at y, s = height
    c.save(); c.translate(x, y); c.scale(s / 100, s / 100); c.strokeStyle = c.fillStyle = o.ink || DARK; c.lineCap = c.lineJoin = 'round';
    const hip = [0, -48], neck = [o.lean || 0, -82]; c.lineWidth = 9;
    c.beginPath(); c.moveTo(-(o.step || 7), 0); c.lineTo(-3 - (o.knee || 0), -24); c.lineTo(...hip); c.lineTo(4 + (o.knee || 0), -24); c.lineTo(o.step || 7, 0); c.stroke();
    c.lineWidth = 17; c.beginPath(); c.moveTo(...hip); c.lineTo(neck[0], neck[1] + 8); c.stroke();
    c.lineWidth = 6.5; for (const h of o.hands || [[-12, -45], [12, -45]]) { c.beginPath(); c.moveTo(neck[0], neck[1] + 7); c.lineTo((neck[0] + h[0]) / 2 + (h[2] || 0), (neck[1] + h[1]) / 2 + 9); c.lineTo(h[0], h[1]); c.stroke(); }
    c.beginPath(); c.arc(neck[0] * 1.15, -92, 8.5, 0, 7); c.fill(); if (o.extra) o.extra(c); c.restore();
  };
  const lifeScenes = [
    { at: [0, 0, 256, 256], draw(c, t) {                 // watching TV
      const f = .6 + .4 * Math.sin(t * 2.3) * Math.sin(t * 5.1); c.fillStyle = `rgba(${90 + 70 * f},${130 + 60 * f},255,.95)`; c.fillRect(150, 104, 84, 52); c.fillStyle = DARK; c.fillRect(146, 156, 92, 5); c.fillRect(140, 200, 104, 56);
      c.beginPath(); c.roundRect(16, 176, 100, 80, 14); c.fill(); c.beginPath(); c.arc(70, 160, 17, 0, 7); c.fill(); c.fillRect(52, 172, 38, 40); c.fillStyle = `rgba(120,160,255,${.12 * f})`; c.beginPath(); c.moveTo(150, 104); c.lineTo(20, 80); c.lineTo(20, 220); c.lineTo(150, 156); c.fill(); } },
    { at: [256, 0, 256, 256], draw(c, t) {               // cat on the window ledge
      c.fillStyle = c.strokeStyle = DARK; c.fillRect(0, 232, 256, 24); const h = Math.sin(t * .7) * 3; c.beginPath(); c.ellipse(120, 200, 27, 38, 0, 0, 7); c.fill(); c.beginPath(); c.arc(120 + h, 152, 20, 0, 7); c.fill();
      c.beginPath(); c.moveTo(103 + h, 146); c.lineTo(104 + h, 120); c.lineTo(118 + h, 136); c.lineTo(134 + h, 120); c.lineTo(138 + h, 146); c.fill(); c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(142, 226); c.quadraticCurveTo(190, 228, 186 + 8 * Math.sin(t * 1.6), 186); c.stroke();
      c.fillRect(206, 176, 30, 56); c.beginPath(); c.ellipse(221, 150, 30, 34, 0, 0, 7); c.fill(); } },
    { at: [512, 0, 256, 256], draw(c, t) {               // working late at a desk
      c.fillStyle = DARK; c.fillRect(70, 186, 186, 9); c.fillRect(84, 190, 8, 66); c.fillRect(236, 190, 8, 66); c.fillStyle = '#ffd58a'; c.fillRect(150, 120, 74, 50); c.fillStyle = '#4fc07a'; for (let i = 0; i < 7; i++) { const v = 8 + 15 * Math.abs(Math.sin(i * 1.7 + Math.floor(t * .6))); c.fillStyle = i % 3 ? '#1f8a48' : '#c23a22'; c.fillRect(156 + i * 9, 160 - v, 6, v); } c.fillStyle = DARK; c.fillRect(183, 170, 8, 18);
      c.beginPath(); c.arc(84, 120 + Math.sin(t * 1.1), 17, 0, 7); c.fill(); c.beginPath(); c.roundRect(60, 136, 46, 78, 16); c.fill(); c.lineWidth = 11; c.lineCap = 'round'; c.strokeStyle = DARK; c.beginPath(); c.moveTo(88, 152); c.lineTo(112, 180); c.lineTo(142 + 3 * Math.sin(t * 9), 181); c.stroke(); c.fillRect(44, 200, 76, 8); c.fillRect(78, 206, 8, 50); } },
    { at: [768, 0, 256, 256], draw(c, t) {               // someone waters a plant
      person(c, 92, 254, 172, { lean: 3, hands: [[-10, -50], [34, -58 + 2 * Math.sin(t)]], extra: g => { g.fillRect(32, -62, 14, 11); g.lineWidth = 3; g.beginPath(); g.moveTo(45, -59); g.lineTo(56, -66); g.stroke(); } });
      c.fillStyle = DARK; c.fillRect(196, 212, 34, 44); c.strokeStyle = '#1c2a18'; c.lineWidth = 7; c.lineCap = 'round'; for (let i = -3; i < 4; i++) { c.beginPath(); c.moveTo(213, 214); c.quadraticCurveTo(213 + i * 7, 170, 213 + i * 15 + Math.sin(t + i) * 2, 160 + Math.abs(i) * 11); c.stroke(); } } },
    { at: [0, 256, 768, 256], draw(c, t) {               // badminton
      const k = (t * .8) % 2, s = k < 1 ? k : 2 - k, x = mix(168, 600, s), y = 148 - 120 * Math.sin(Math.PI * s), hitL = Math.max(0, 1 - Math.min(k, 2 - k) * 5), hitR = Math.max(0, 1 - Math.abs(k - 1) * 5);
      const racket = (hx, hy, a) => g => { g.save(); g.translate(hx, hy); g.rotate(a); g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -18); g.stroke(); g.beginPath(); g.ellipse(0, -29, 8, 11, 0, 0, 7); g.stroke(); g.restore(); };
      person(c, 130 + 8 * Math.sin(t * 1.5), 250, 158, { step: 17, knee: 5, lean: 4, hands: [[-20, -62], [22, -92 + 26 * (1 - hitL)]], extra: racket(22, -92 + 26 * (1 - hitL), .35 + .9 * hitL) });
      person(c, 636 + 8 * Math.sin(t * 1.3 + 2), 250, 158, { step: 17, knee: 5, lean: -4, hands: [[20, -62], [-22, -92 + 26 * (1 - hitR)]], extra: racket(-22, -92 + 26 * (1 - hitR), -.35 - .9 * hitR) });
      c.strokeStyle = DARK; c.lineWidth = 5; c.beginPath(); c.moveTo(384, 252); c.lineTo(384, 150); c.stroke(); c.lineWidth = 2; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(372, 152 + i * 11); c.lineTo(396, 152 + i * 11); c.stroke(); } c.fillStyle = '#fff6df'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); c.beginPath(); c.moveTo(x - 4, y); c.lineTo(x - (k < 1 ? 16 : -16), y - 8); c.lineTo(x - (k < 1 ? 16 : -16), y + 6); c.fill(); } },
    { at: [768, 256, 256, 256], draw(c, t) {             // two people dance
      const a = Math.sin(t * 1.8) * 6; person(c, 104 + a, 254, 170, { lean: 4, step: 9, hands: [[22, -66], [26, -84]] }); person(c, 152 + a, 254, 158, { lean: -4, step: 10, hands: [[-22, -72], [-26, -92]] }); } },
    { at: [0, 512, 512, 256], draw(c, t) {               // dinner with friends
      c.fillStyle = DARK; c.fillRect(110, 186, 292, 9); c.fillRect(130, 190, 9, 66); c.fillRect(372, 190, 9, 66); for (const [x, i] of [[80, 0], [200, 1], [312, 2], [432, 3]]) { const b = Math.sin(t * 1.3 + i * 2) * 2; c.beginPath(); c.arc(x, 128 + b, 16, 0, 7); c.fill(); c.beginPath(); c.roundRect(x - 23, 145 + b, 46, 62, 15); c.fill(); }
      c.strokeStyle = DARK; c.lineWidth = 2; c.beginPath(); c.moveTo(256, 0); c.lineTo(256, 52); c.stroke(); c.fillStyle = '#ffe2a6'; c.beginPath(); c.moveTo(236, 76); c.lineTo(248, 52); c.lineTo(264, 52); c.lineTo(276, 76); c.fill(); } },
    { at: [512, 512, 256, 256], draw(c, t) {             // playing guitar
      c.fillStyle = DARK; c.fillRect(88, 206, 74, 50); c.beginPath(); c.arc(128, 116 + Math.sin(t * 2), 17, 0, 7); c.fill(); c.beginPath(); c.roundRect(106, 132, 46, 84, 16); c.fill(); c.fillStyle = '#5a2b12'; c.beginPath(); c.ellipse(138, 184, 25, 19, -.3, 0, 7); c.fill(); c.strokeStyle = '#5a2b12'; c.lineWidth = 7; c.beginPath(); c.moveTo(146, 178); c.lineTo(212, 142); c.stroke(); c.strokeStyle = DARK; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.moveTo(112, 146); c.lineTo(104, 176); c.lineTo(136, 182 + 4 * Math.sin(t * 7)); c.stroke(); c.beginPath(); c.moveTo(146, 146); c.lineTo(176, 172); c.lineTo(190, 156); c.stroke(); } },
    { at: [768, 512, 256, 256], draw(c, t) {             // looking out at you
      person(c, 128, 254, 184, { hands: [[-16, -46], [26, -104 + 5 * Math.sin(t * 5)]] }); } },
  ];
  const drawLife = t => { for (const s of lifeScenes) { const [x, y, w, h] = s.at; L2.save(); L2.beginPath(); L2.rect(x, y, w, h); L2.clip(); L2.clearRect(x, y, w, h); L2.translate(x, y); s.draw(L2, t); L2.restore(); } lifeTex.needsUpdate = true; };
  {
    // column (0..11), floor, scene number. They sit beside the path of the climbing camera
    const put = [[7, 8, 3], [3, 11, 0], [6, 14, 2], [4, 17, 8], [7, 20, 6], [3, 23, 1], [8, 25, 7], [4, 28, 4], [8, 31, 2], [2, 33, 5], [6, 35, 0], [9, 37, 1], [3, 39, 6], [7, 42, 5], [4, 44, 8], [1, 46, 2], [8, 48, 3], [5, 50, 7], [2, 52, 1], [8, 54, 2], [10, 56, 0], [1, 57, 7], [1, 60, 5], [9, 61, 8]];
    const rect = [], at = [], tint = [], tints = [[.80, .50, .25, 1.15], [.72, .44, .30, 1], [.85, .62, .36, 1.1], [.62, .42, .52, 1]];
    put.forEach(([cx, fy, s], i) => { const a = lifeScenes[s].at, n = a[2] / 256; rect.push(-HERO.w / 2 + CELL_W * (cx + .06), HERO.base + FLOOR * (fy + .10), CELL_W * (n - .12), FLOOR * .82);
      at.push(a[0] / 1024, 1 - (a[1] + a[3]) / 768, a[2] / 1024, a[3] / 768); tint.push(...tints[i % 4]); });
    const q = new THREE.PlaneGeometry(1, 1); q.translate(.5, .5, 0);
    addMesh(instanced(q, { iRect: [rect, 4], iAtlas: [at, 4], iTint: [tint, 4] }, put.length), material(LIFE_VS, LIFE_FS, { uMap: { value: lifeTex } }), 0);
  }

  /* ---------------------------------------------- the big window and the room behind it */
  const roomTex = keep(new THREE.CanvasTexture(room.canvas));
  roomTex.magFilter = THREE.NearestFilter; roomTex.minFilter = THREE.LinearMipmapLinearFilter; roomTex.generateMipmaps = true;
  const uOut = { value: 1 };                              // 1 = seen from outside (a bit brighter), 0 = exact colours
  const PZ = FRONT - ROOM_DEPTH;                          // z of the room picture
  {
    const P = [], UV = [], S = [], I = [], w = ROOM_W / 2, h = ROOM_H / 2;
    const quad = (pts, uv, s) => { const n = P.length / 3; pts.forEach((p, i) => { P.push(p[0], ROOM_Y + p[1], p[2]); UV.push(...uv[i]); S.push(s[i]); }); I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
    const e = .004, Z = PZ, F = FRONT + .02;
    quad([[-w, -h, Z], [w, -h, Z], [w, h, Z], [-w, h, Z]], [[0, 0], [1, 0], [1, 1], [0, 1]], [1, 1, 1, 1]);
    // side walls, floor and ceiling repeat the picture's own edge colours towards you
    quad([[-w, -h, F], [-w, -h, Z], [-w, h, Z], [-w, h, F]], [[e, 0], [e, 0], [e, 1], [e, 1]], [.35, .9, .9, .35]);
    quad([[w, -h, Z], [w, -h, F], [w, h, F], [w, h, Z]], [[1 - e, 0], [1 - e, 0], [1 - e, 1], [1 - e, 1]], [.9, .35, .35, .9]);
    quad([[-w, h, Z], [w, h, Z], [w, h, F], [-w, h, F]], [[0, 1 - e], [1, 1 - e], [1, 1 - e], [0, 1 - e]], [.8, .8, .3, .3]);
    quad([[-w, -h, F], [w, -h, F], [w, -h, Z], [-w, -h, Z]], [[0, e], [1, e], [1, e], [0, e]], [.4, .4, .9, .9]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(UV), 2)); g.setAttribute('shade', new THREE.BufferAttribute(new Float32Array(S), 1)); g.setIndex(I);
    addMesh(g, material(ROOM_VS, ROOM_FS, { uMap: { value: roomTex }, uOut }, { side: THREE.DoubleSide }), 0);
  }
  const frame = new Glue();
  {
    const w = ROOM_W / 2, h = ROOM_H / 2, sx = CELL_W * 2, sy = FLOOR * 1.5, z = FRONT, stone = [.20, .15, .16], gold = [1, .68, .28];
    // stone surround, 4 windows wide and 3 floors high, lined up with the other windows
    frame.box(sx * 2, sy - h - .3, .7, 0, ROOM_Y + h + .3, z + .2, stone).box(sx * 2, sy - h - .3, .7, 0, ROOM_Y - sy, z + .2, stone);
    for (const s of [-1, 1]) frame.box(sx - w - .3, h * 2 + .6, .7, s * (sx + w + .3) / 2, ROOM_Y - h - .3, z + .2, stone);
    // metal frame and a thin line of warm light
    for (const s of [-1, 1]) { frame.box(.3, h * 2 + .6, .9, s * (w + .15), ROOM_Y - h - .3, z + .2, [.07, .055, .06]); frame.box(w * 2 + .6, .3, .9, 0, ROOM_Y + (s > 0 ? h : -h - .3), z + .2, [.07, .055, .06]);
      frame.box(.07, h * 2 + .74, .06, s * (w + .34), ROOM_Y - h - .37, z + .62, gold, 1.5); frame.box(w * 2 + .74, .07, .06, 0, ROOM_Y + (s > 0 ? h + .30 : -h - .37), z + .62, gold, 1.5); }
    frame.box(sx * 2 + .6, .35, 1.5, 0, ROOM_Y - sy - .1, z + .5, [.24, .18, .18]);
  }
  addMesh(frame.geometry(), material(PROP_VS, PROP_FS, { uLampA: { value: new THREE.Vector3(0, ROOM_Y - 7, FRONT + 5) }, uLampB: { value: new THREE.Vector3(0, ROOM_Y + 14, FRONT + 9) } }), 0);
  // two sliding sashes that open as you arrive
  const sashG = new Glue(); { const w = ROOM_W / 4, h = ROOM_H / 2, c = [.085, .065, .07];
    for (const s of [-1, 1]) sashG.box(.13, h * 2, .12, s * (w - .065), -h, 0, c).box(w * 2, .13, .12, 0, s > 0 ? h - .13 : -h, 0, c); sashG.box(.06, h * 2, .09, 0, -h, 0, c); sashG.box(w * 2, .06, .09, 0, h * .42, 0, c); }
  const sashGeo = sashG.geometry(), sashMat = material(PROP_VS.replace('vec3 p=position', 'vec3 p=(modelMatrix*vec4(position,1.)).xyz'), PROP_FS, { uLampA: { value: new THREE.Vector3(0, ROOM_Y, FRONT - 3) }, uLampB: { value: new THREE.Vector3(0, -999, 0) } });
  const sash = [-1, 1].map(s => { const m = addMesh(sashGeo, sashMat, 0); m.userData.s = s; return m; });

  /* ---------------------------------------------- hero roof */
  {
    const g = new Glue(), y = HERO.h, hw = HERO.w / 2, hd = HERO.d / 2, zc = HERO.z, wall = [.20, .16, .19], metal = [.30, .27, .31], dark = [.13, .11, .14];
    for (const s of [-1, 1]) { // parapet with a coping stone and a green light line on the inside
      g.box(HERO.w, 1.05, .5, 0, y, zc + s * (hd - .25), wall).box(HERO.w + .2, .12, .74, 0, y + 1.05, zc + s * (hd - .25), metal).box(HERO.w - 1.2, .05, .05, 0, y + .92, zc + s * (hd - .55), [.09, .60, .22], .8);
      g.box(.5, 1.05, HERO.d, s * (hw - .25), y, zc, wall).box(.74, .12, HERO.d + .2, s * (hw - .25), y + 1.05, zc, metal).box(.05, .05, HERO.d - 1.2, s * (hw - .55), y + .92, zc, [.09, .60, .22], .8);
    }
    // wooden deck on the right, everything tall stands behind you
    for (let i = 0; i < 24; i++) g.box(.52, .08, 11.5, -20.6 + i * .58, y, -27.2, [.22 + .05 * Math.sin(i * 7.1), .125, .08]);
    g.box(8, 4.2, 6, 13, y, zc - 12, wall).box(8.6, .25, 6.6, 13, y + 4.2, zc - 12, metal).box(1.3, 2.4, .1, 11.4, y, zc - 8.96, [1, .66, .32], 1.1);
    for (const [x, z] of [[-9, -14], [-13, -14], [-9, -9.5]]) g.box(2.8, 1.9, 2.8, x, y + .3, zc + z, metal).add(new THREE.CylinderGeometry(1, 1, .3, 18), x, y + 2.3, zc + z, dark).box(2.5, .3, 2.5, x, y, zc + z, dark);
    g.add(new THREE.CylinderGeometry(3, 3.1, 5.2, 24), 15, y + 6.6, zc + 1, [.24, .14, .10]).add(new THREE.ConeGeometry(3.4, 1.9, 24), 15, y + 10.1, zc + 1, dark);
    for (const a of [1, 3, 5, 7]) g.box(.26, 4, .26, 15 + 2.2 * Math.cos(a * Math.PI / 4), y, zc + 1 + 2.2 * Math.sin(a * Math.PI / 4), metal);
    // antenna foot (the wick of the candle)
    for (let i = 0; i < 7; i++) { const s = 2.6 - i * .3; for (const a of [0, 1, 2, 3]) g.box(.16, 2.2, .16, s * (a & 1 ? 1 : -1) * .5, y + i * 2, zc + s * (a & 2 ? 1 : -1) * .5, metal); g.box(s + .1, .1, s + .1, 0, y + i * 2 + 2, zc, metal); }
    // two chairs, a low table with a candle, and a string of bulbs over the deck
    const cz = -24.6, cxx = -12.6;
    for (const [x, r] of [[cxx - 1.6, Math.PI + .3], [cxx + 1.6, Math.PI - .3]]) { const bx2 = Math.sin(r) * -.45, bz2 = Math.cos(r) * -.45;
      g.box(.95, .12, .9, x, y + .45, cz, [.40, .24, .14], 0, [0, r, 0]).box(.95, .95, .1, x + bx2, y + .5, cz + bz2, [.40, .24, .14], 0, [.2, r, 0]).box(.9, .45, .85, x, y, cz, dark, 0, [0, r, 0]); }
    g.add(new THREE.CylinderGeometry(.42, .42, .06, 20), cxx, y + .5, cz + .5, metal).add(new THREE.CylinderGeometry(.05, .05, .5, 8), cxx, y + .25, cz + .5, metal).add(new THREE.CylinderGeometry(.06, .06, .16, 8), cxx, y + .61, cz + .5, [1, .7, .3], 2.);
    const poles = [[-20.4, -32.6], [-20.4, -21.6], [-7.2, -21.6], [-7.2, -32.6]];
    for (const [x, z] of poles) g.box(.1, 3.3, .1, x, y, z, metal);
    const bulb = new THREE.IcosahedronGeometry(.06, 1);
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [0, 2]]) for (let i = 0; i <= 15; i++) { const t = i / 15, sag = 4 * t * (1 - t) * .8, X = mix(poles[a][0], poles[b][0], t), Y = y + 3.25 - sag, Z = mix(poles[a][1], poles[b][1], t); g.add(bulb, X, Y, Z, [1, .74, .38], 2.3); glow(X, Y, Z, [1, .62, .28], .34, 0); }
    const roofGeo = g.geometry();
    addMesh(roofGeo, material(PROP_VS, PROP_FS, { uLampA: { value: new THREE.Vector3(-12.6, y + 2.6, -26) }, uLampB: { value: new THREE.Vector3(-4, y + 3, zc + 2) } }), 0);
  }

  // every light dot of the city in one draw call
  addMesh(instanced(new THREE.PlaneGeometry(1, 1), { iPos: [col(glows, g => g.slice(0, 3)), 3], iCol: [col(glows, g => g.slice(3, 6)), 3], iS: [col(glows, g => g.slice(6)), 4] }, glows.length), material(GLOW_VS, GLOW_FS, {}, ADD), 11);

  /* ---------------------------------------------- 3. camera path
     Each key: p, camera x y z, look-at x y z. Between keys we use smooth curves (cubic Hermite). */
  let aspect = 16 / 9, wide = 1;
  let rideKeys = [], roofKeys = [];
  const fovNow = () => mix(64, 50, wide);
  function buildKeys() {
    const f = Math.tan(fovNow() * Math.PI / 360), visible = Math.min(ROOM_H, ROOM_W / aspect);
    const endZ = PZ + visible / (2 * f) * .995;            // exactly here the picture covers the screen
    const W = wide, fov = fovNow();
    rideKeys = [                                           // the last number is the lens (vertical angle)
      [0.00, mix(-32, -64, W), 44, 884, mix(-14, -100, W), mix(66, 42, W), 0, mix(56, 42.5, W)],
      [0.10, mix(-5, -42, W), 50, 768, mix(-4, -64, W), 58, 0, mix(58, 43, W)],
      [0.20, 0, 42, 650, mix(0, -2, W), 50, 200, mix(60, 46, W)],
      [0.30, 0, 11, 515, 0, 24, 220, fov],
      [0.41, 0, 4.4, 335, 0, 19, 110, fov],
      [0.52, 0, 4.2, 140, 0, 40, -10, fov],
      [0.60, -1, 22, 42, 0, 62, -20, fov],
      [0.67, -4, 76, 5, 1, 86, -20, fov],
      [0.75, 4, 165, 2, -1, 172, -20, fov],
      [0.81, 2, 224, 8, 0, ROOM_Y - 2, -20, fov],
      [0.86, 0, ROOM_Y, 4, 0, ROOM_Y, -28, fov],
      [1.00, 0, ROOM_Y, endZ, 0, ROOM_Y, endZ - 24, fov],
    ];
    const y = HERO.h;                                        // on the roof, looking back down the avenue to the river
    roofKeys = [
      [0.0, 3, y + mix(3.9, 3.3, W), mix(-21.9, -22.7, W), mix(0, 14, W), y - 62, 130, fov],
      [0.5, 3, y + mix(6.6, 5.6, W), mix(-24, -26, W), mix(-8, -14, W), y - 68, 130, fov],
      [1.0, 2, y + 10.5, -33, mix(-96, -72, W), y - 84, 130, fov],
    ];
  }
  function sample(keys, p, out) {
    p = clamp(p, keys[0][0], keys[keys.length - 1][0]);
    let i = 0; while (i < keys.length - 2 && p > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], h = b[0] - a[0], t = (p - a[0]) / h, t2 = t * t, t3 = t2 * t;
    const slope = (k, c) => {                               // speed at a key; limited so the path never overshoots
      if (k === 0 || k === keys.length - 1) return 0;
      const l = (keys[k][c] - keys[k - 1][c]) / (keys[k][0] - keys[k - 1][0]), r = (keys[k + 1][c] - keys[k][c]) / (keys[k + 1][0] - keys[k][0]);
      return l * r <= 0 ? 0 : 2 * l * r / (l + r);
    };
    for (let c = 1; c < 8; c++) out[c - 1] = (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * slope(i, c) + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * h * slope(i + 1, c);
    return out;
  }

  /* ---------------------------------------------- 4. glow passes */
  const type = canHalf ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const rt = (w, h, samples = 0, depth = false) => new THREE.WebGLRenderTarget(w, h, { type, samples, depthBuffer: depth, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  const LEVELS = small ? 4 : 5;
  let main = rt(4, 4, small ? 2 : 4, true); const chain = Array.from({ length: LEVELS }, () => rt(4, 4));
  const quadScene = new THREE.Scene(), quadCam = new THREE.Camera();
  const tri = keep(new THREE.BufferGeometry()); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const flat = { depthTest: false, depthWrite: false, toneMapped: false };
  const downM = keep(new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: DOWN_FS, uniforms: { uMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } }, ...flat }));
  const upM = keep(new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: UP_FS, uniforms: { uMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uGain: { value: 1 } }, ...flat, transparent: true, blending: THREE.AdditiveBlending }));
  const finM = keep(new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: FINAL_FS, uniforms: { uMap: { value: null }, uBloom: { value: null }, uBloomK: { value: 1 }, uLook: { value: 1 }, uSeed: { value: 0 }, uCalm: { value: new THREE.Vector4() } }, ...flat }));
  const quadMesh = new THREE.Mesh(tri, finM); quadMesh.frustumCulled = false; quadScene.add(quadMesh);
  const pass = (mat, target) => { quadMesh.material = mat; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); };

  /* ---------------------------------------------- 5. state, drawing, API */
  let cssW = 300, cssH = 150, scale = 1;                    // scale drops when the computer is slow
  let mode = 'ride', rideT = 0, rideP = 0, roofT = 0, roofQ = 0, ptx = 0, pty = 0, px = 0, py = 0;
  let running = false, raf = 0, last = 0, dirty = true, roomAt = -9, lifeAt = -9, avg = 16, slow = 0, before = 0, noGain = 0, settled = false, dead = false;
  const frames = [];                                       // length of the last 60 moving frames, in seconds
  const counts = { calls: 0, triangles: 0 }, K = new Float64Array(7), eye = new THREE.Vector3(), look = new THREE.Vector3();
  // sharpness: screen limit, and never more than about 5 million pixels
  const baseDpr = () => Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2, Math.max(1, Math.sqrt(5e6 / (cssW * cssH))));

  function resize(w, h) {
    cssW = Math.max(1, w || canvas.clientWidth || 300); cssH = Math.max(1, h || canvas.clientHeight || 150);
    aspect = cssW / cssH; wide = smooth(.55, 1.35, aspect);
    camera.aspect = aspect; camera.fov = fovNow(); camera.updateProjectionMatrix(); buildKeys();
    renderer.setPixelRatio(baseDpr() * scale); renderer.setSize(cssW, cssH, false);
    const W = canvas.width, H = canvas.height; main.setSize(W, H);
    chain.forEach((t, i) => t.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1))));
    U.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / H;
    dirty = true;
  }

  function placeCamera() {
    sample(mode === 'ride' ? rideKeys : roofKeys, mode === 'ride' ? rideP : roofQ, K);
    if (Math.abs(camera.fov - K[6]) > 1e-4) { camera.fov = K[6]; camera.updateProjectionMatrix(); U.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / canvas.height; }
    // pointer look-around fades out on the way into the room, so the picture always covers the screen
    const free = mode === 'ride' ? 1 - smooth(.80, .97, rideP) : 1;
    eye.set(K[0], K[1], K[2]); look.set(K[3], K[4], K[5]);
    const dist = eye.distanceTo(look); let sx = px * .055, sy = -py * .035;
    if (!still) { const t = U.uTime.value; sx += Math.sin(t * .31) * .004; sy += Math.sin(t * .23 + 1) * .003; }
    look.x += sx * dist * free; look.y += sy * dist * free;
    camera.position.copy(eye); camera.lookAt(look); camera.updateMatrixWorld();
    U.uCam.value.copy(eye);
  }

  function draw(now) {
    const t = U.uTime.value; U.uTravel.value = t * CAR_SPEED;
    placeCamera();
    const inRide = mode === 'ride';
    // the small animated pictures are refreshed only when they can be seen
    const gap = rideP > .84 ? 1 / 30 : .12;
    if (inRide && rideP > .5 && (still || now - roomAt > gap)) { room.draw(still ? 0 : t, px, py); roomTex.needsUpdate = true; roomAt = now; }
    else if (roomAt < 0) { room.draw(still ? 0 : t, 0, 0); roomTex.needsUpdate = true; roomAt = now; }
    if (lifeAt < 0 || (!still && inRide && rideP > .48 && rideP < .9 && now - lifeAt > .07)) { drawLife(t); lifeAt = now; }
    uOut.value = inRide ? 1 - smooth(.84, .98, rideP) : 1;
    const open = inRide ? smooth(.83, .90, rideP) : 0;
    for (const m of sash) { m.position.set(m.userData.s * (ROOM_W / 4 + open * (ROOM_W / 2 + .1)), ROOM_Y, FRONT + (open > 0 ? .72 : .3)); m.updateMatrix(); m.updateMatrixWorld(true); m.visible = open < .999; }

    renderer.info.reset();
    renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
    let src = main;
    for (let i = 0; i < LEVELS; i++) { downM.uniforms.uMap.value = src.texture; downM.uniforms.uTexel.value.set(1 / src.width, 1 / src.height); downM.uniforms.uFirst.value = i ? 0 : 1; pass(downM, chain[i]); src = chain[i]; }
    for (let i = LEVELS - 1; i > 0; i--) { upM.uniforms.uMap.value = chain[i].texture; upM.uniforms.uTexel.value.set(1 / chain[i].width, 1 / chain[i].height); upM.uniforms.uGain.value = .82; pass(upM, chain[i - 1]); }
    const enter = inRide ? smooth(.84, 1, rideP) : 0, F = finM.uniforms;
    F.uMap.value = main.texture; F.uBloom.value = chain[0].texture; F.uBloomK.value = .60 * (1 - enter); F.uLook.value = 1 - enter; F.uSeed.value = still ? 0 : (now * 60 | 0) % 61;
    F.uCalm.value.set(inRide ? .45 * (1 - smooth(.06, .22, rideP)) * mix(.8, 1, wide) : 0, inRide ? 0 : .28 * wide, inRide ? 0 : .5, 0);
    pass(finM, null);
    counts.calls = renderer.info.render.calls; counts.triangles = renderer.info.render.triangles;
    dirty = false;
  }

  function tick(ms) {
    if (!running || dead) return;
    raf = requestAnimationFrame(tick); if (lost) return;
    const now = ms / 1000, raw = last ? now - last : 1 / 60, dt = Math.min(raw, .1); last = now;
    if (still) {
      if (rideP !== rideT || roofQ !== roofT || px !== ptx || py !== pty) { rideP = rideT; roofQ = roofT; px = py = 0; ptx = pty = 0; dirty = true; }
      if (dirty) draw(now); return;
    }
    if (raw < 1) { frames.push(raw); if (frames.length > 60) frames.shift(); }
    U.uTime.value += dt;
    const k = 1 - Math.exp(-dt * 9), k2 = 1 - Math.exp(-dt * 3.5);
    rideP += (rideT - rideP) * k; roofQ += (roofT - roofQ) * k; if (Math.abs(rideT - rideP) < 2e-5) rideP = rideT;
    px += (ptx - px) * k2; py += (pty - py) * k2;
    draw(now);
    // slow computer? use fewer pixels. If that does not help (a 30 Hz screen, for example) go back and stop trying
    if (raw < .5) { avg += (raw * 1000 - avg) * .06; slow = avg > 24 ? slow + 1 : 0; }
    if (slow > 50 && scale > .5 && !settled) {
      if (before && avg > before * .94) { if (++noGain > 1) { settled = true; scale = avg > 40 ? .5 : 1; } } else noGain = 0;
      if (!settled) { before = avg; scale = Math.max(.5, scale * .84); }
      slow = 0; resize(cssW, cssH);
    }
  }

  /* what is under the pointer? a plain ray against plain boxes, done on the CPU */
  const inv = new THREE.Matrix4(), dir = new THREE.Vector3();
  const faceSeed = (seed, n) => seed + (n.x ? .37 : 0) + (n.x + n.z > 0 ? .11 : 0);
  function pick(x, y) {
    placeCamera(); inv.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    dir.set(x / cssW * 2 - 1, 1 - y / cssH * 2, .5).applyMatrix4(inv).sub(eye).normalize();
    if (mode === 'ride' && rideP > .8) {
      const t = (PZ - eye.z) / dir.z, u = (eye.x + dir.x * t) / ROOM_W + .5, v = .5 - (eye.y + dir.y * t - ROOM_Y) / ROOM_H;
      if (t > 0 && u >= 0 && u <= 1 && v >= 0 && v <= 1) { const id = room.hit(u, v); return id ? { kind: 'screen', id, x, y } : null; }
    }
    let best = null, bt = dir.y < 0 ? -eye.y / dir.y : 1e9;
    for (const b of boxes) {
      let t0 = .01, t1 = bt, ax = -1, ok = true; const mn = [b.x - b.w / 2, b.y, b.z - b.d / 2], mx = [b.x + b.w / 2, b.y + b.h, b.z + b.d / 2], o = [eye.x, eye.y, eye.z], d = [dir.x, dir.y, dir.z];
      for (let i = 0; i < 3; i++) { let a = (mn[i] - o[i]) / d[i], c = (mx[i] - o[i]) / d[i]; if (a > c) [a, c] = [c, a]; if (a > t0) { t0 = a; ax = i; } if (c < t1) t1 = c; if (t0 > t1) { ok = false; break; } }
      if (ok && ax >= 0 && t0 < bt) { bt = t0; best = { b, ax }; }
    }
    if (!best) return null;
    const { b, ax } = best, hx = eye.x + dir.x * bt, hy = eye.y + dir.y * bt, hz = eye.z + dir.z * bt;
    const B = buildings.find(q => Math.abs(b.x - q.x) <= q.w / 2 && Math.abs(b.z - q.z) <= q.d / 2); if (!B) return null;
    const m = B.m, out = { kind: 'building', month: m.month, open: m.open, high: m.high, low: m.low, close: m.close, change: m.change, x, y };
    if (ax === 1 || b.kind === 2 || b.kind === 4) return out;
    // the same window grid as in the shader
    const n = ax === 0 ? { x: -Math.sign(dir.x), z: 0 } : { x: 0, z: -Math.sign(dir.z) }, W = ax === 0 ? b.d : b.w, u = (ax === 0 ? -(hz - b.z) * n.x : (hx - b.x) * n.z) + W / 2;
    const cw = b.kind === 3 ? CELL_W : [2.5, 3.6, 1.9, 1.7, 3.2][b.style], fh = b.kind === 3 ? FLOOR : 3.3, nx = Math.max(1, Math.floor(W / cw + .5)), iy = Math.floor((hy - b.y) / fh), ix = Math.floor(u / W * nx);
    const pxTall = fh / (bt * U.uPx.value) / (canvas.height / cssH);
    if (pxTall < 15 || iy >= Math.floor((b.h - b.crown - .6) / fh) || (b.kind === 1 && iy < 1) || (b.y === 0 && hy < 4.6)) return out;
    return { ...out, kind: 'window', key: [faceSeed(b.seed, n), ix, iy] };
  }
  const toggled = [];
  function toggleWindow(hit) {                             // click a window: light on, click again: light off
    if (!hit || hit.kind !== 'window') return false;
    const [s, i, j] = hit.key; let t = toggled.find(v => Math.abs(v.x - s) < 1e-5 && v.y === i && v.z === j);
    if (t) t.w = t.w ? 0 : 1; else { t = new THREE.Vector4(s, i, j, 1); toggled.push(t); if (toggled.length > 16) toggled.shift(); }
    toggled.forEach((v, n) => U.uTog.value[n].copy(v)); U.uTogN.value = toggled.length; dirty = true; return !!t.w;
  }

  /* the browser may take the graphics memory away (sleep, driver reset). three.js rebuilds its parts
     when it comes back; we only pause, tell the page, and then draw everything again */
  let lost = false;
  const onGone = e => { e.preventDefault(); lost = true; if (onLost) onLost(); };
  const onBack = () => { lost = false; roomAt = lifeAt = -9; lotTex.needsUpdate = true; last = 0; resize(cssW, cssH); if (onRestored) onRestored(); };
  canvas.addEventListener('webglcontextlost', onGone); canvas.addEventListener('webglcontextrestored', onBack);

  resize();
  return {
    setRide(p) { rideT = clamp(+p || 0); if (mode !== 'ride') { mode = 'ride'; rideP = rideT; } if (still) dirty = true; },
    setRoof(q) { roofT = clamp(+q || 0); if (mode !== 'roof') { mode = 'roof'; roofQ = roofT; } if (still) dirty = true; },
    setPointer(nx, ny) { if (still) return; ptx = clamp(nx, -1, 1); pty = clamp(ny, -1, 1); },
    resize,
    start() { if (running || dead) return; running = true; last = 0; dirty = true; raf = requestAnimationFrame(tick); },
    stop() { running = false; cancelAnimationFrame(raf); },
    redraw() { dirty = true; },                             // for 'still' mode, after room.hover() changed the picture
    pick, toggleWindow,
    stats: () => ({ ...counts, cars: cars.length, buildings: buildings.length, boxes: boxes.length, glows: glows.length, fps: frames.length ? +(frames.length / frames.reduce((a, b) => a + b, 0)).toFixed(1) : 0, scale: +scale.toFixed(2), pixelRatio: +(baseDpr() * scale).toFixed(2), frameMs: +avg.toFixed(1) }),
    dispose() { if (dead) return; canvas.removeEventListener('webglcontextlost', onGone); canvas.removeEventListener('webglcontextrestored', onBack); dead = true; running = false; cancelAnimationFrame(raf); trash.forEach(x => x.dispose()); main.dispose(); chain.forEach(t => t.dispose()); renderer.dispose(); },
    _debug: { renderer, target: () => main, boxes, camera, eye, place(p, q) { if (q == null) { mode = 'ride'; rideP = rideT = p; } else { mode = 'roof'; roofQ = roofT = q; } placeCamera(); return [eye.x, eye.y, eye.z]; }, time(t) { U.uTime.value = t; dirty = true; } },
  };
}
