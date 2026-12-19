// "Interaja com o Vex": a full-page soft-body toy.
// The body is a ring of points solved with position-based dynamics: every substep the
// points move freely, then constraints pull them back toward the rest shape (which is free
// to turn, so he tumbles), keep his volume, forbid folding and keep them inside the page.
// Velocities come from how far the points really moved, so shaking or slamming him can
// never blow the body up. On a phone, tilting it moves gravity and shaking it shakes him.

const ink = '#111';
const tau = Math.PI*2;
const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
const accents = ['#df8718','#3758ff','#9a43f4','#ff681c','#999fff'];
const coarse = () => matchMedia('(pointer: coarse)').matches;

function blob(ctx,x,y,rx,ry,rotation=0,fill=ink) {
  ctx.fillStyle=fill;
  ctx.beginPath();
  ctx.ellipse(x,y,Math.max(.1,rx),Math.max(.1,ry),rotation,0,tau);
  ctx.fill();
}

// Two circles joined by their outer tangents: a strand of ink between them.
function strand(ctx,ax,ay,ar,bx,by,br,fill=ink) {
  const dx=bx-ax, dy=by-ay, d=Math.hypot(dx,dy);
  ctx.fillStyle=fill;
  if (d>Math.abs(ar-br)+.5) {
    const a=Math.atan2(dy,dx), s=Math.acos(clamp((ar-br)/d,-1,1));
    ctx.beginPath();
    ctx.arc(ax,ay,ar,a+s,a-s+tau);
    ctx.arc(bx,by,br,a-s,a+s);
    ctx.closePath();
    ctx.fill();
  }
  blob(ctx,ax,ay,ar,ar,0,fill);
  blob(ctx,bx,by,br,br,0,fill);
}

function closedCurve(ctx,points) {
  const n=points.length;
  ctx.beginPath();
  for (let i=0;i<=n;i++) {
    const p=points[i%n], q=points[(i+1)%n];
    const mx=(p.x+q.x)/2, my=(p.y+q.y)/2;
    if (!i) ctx.moveTo(mx,my);
    else ctx.quadraticCurveTo(p.x,p.y,mx,my);
  }
  ctx.closePath();
}

import { slime, wake } from './slime.js';

// Things a browser only allows from inside a tap: sound, and on iOS the motion sensors
// (after the visitor says yes). Safe to call from any gesture, as often as needed.
let motionAsked=false;
export function askMotion() {
  wake();
  if (motionAsked || !coarse()) return;
  motionAsked=true;
  for (const Sensor of [window.DeviceMotionEvent,window.DeviceOrientationEvent]) {
    try { Sensor?.requestPermission?.().catch(()=>{}); } catch {}
  }
}

export function vexLab(reduced) {
  const root=document.createElement('section');
  root.className='vex-lab';
  root.setAttribute('aria-label','Interaja com o Vex');
  root.innerHTML=`
    <canvas class="vex-paint" aria-hidden="true"></canvas>
    <canvas class="vex-body" role="img" aria-label="Vex, uma gota de tinta com olhos. Dá pra esticar, arrastar e arremessar."></canvas>
    <p class="vex-hint">${coarse()
      ? 'Estique com um ou dois dedos, arraste e arremesse o Vex. Incline ou chacoalhe o celular. Cinco toques e ele explode.'
      : 'Estique, arraste e arremesse o Vex. Cinco toques seguidos e ele explode.'}</p>
    <button type="button" class="vex-clean">Limpar a tinta</button>`;
  const paintCanvas=root.querySelector('.vex-paint');
  const bodyCanvas=root.querySelector('.vex-body');
  const paint=paintCanvas.getContext('2d');
  const ctx=bodyCanvas.getContext('2d');

  const N=32, G=.62, M=3;
  let W=0, H=0, R=70, dpr=1, frame=0, alive=true, lastTime=0;
  const pts=[];
  const flecks=[];
  let cx=0, cy=0, cvx=0, cvy=0, angle=0, spin=0, shiftX=0, shiftY=0, restArea=1;
  // Gravity as a unit-ish vector; a phone's tilt moves it.
  let gx=0, gy=1, upright=0;
  let kickX=0, kickY=0, dizzy=0, clock=0, grounded=false;
  const grabs=new Map();
  let hold=null, pointer=null, blink=0, nextBlink=0, squint=0;
  let taps=0, tapTimer=0, burst=null, pop=1;
  const lastHit={left:0,right:0,top:0,floor:0};

  // Parts hang off the body on springs; offsets are in body radii from the centre.
  const parts=[
    {kind:'eye', ax:-.38, ay:-.2, r:.27},
    {kind:'eye', ax:.38, ay:-.2, r:.27},
    {kind:'drop', ax:-1.02, ay:-.78, r:.1},
    {kind:'drop', ax:.9, ay:-1.02, r:.085},
    {kind:'foot', ax:-.66, ay:.5, r:.24},
    {kind:'foot', ax:.66, ay:.5, r:.24}
  ].map(p=>({...p,dx:0,dy:0,vx:0,vy:0}));

  function restShape() {
    for (let i=0;i<N;i++) {
      const a=i/N*tau-Math.PI/2;
      let x=Math.cos(a)*1.18, y=Math.sin(a)*.94;
      if (y>0) y*=.7;
      // A lumpy crown on top, like ink that has not settled yet.
      const crown=y<0 ? (Math.max(0,Math.sin(a*5+1.1))**2*.13+Math.max(0,Math.sin(a*3+.4))**4*.12)*-Math.sin(a) : 0;
      const p=pts[i]||(pts[i]={x:0,y:0,px:0,py:0,vx:0,vy:0});
      p.ox=x*(1+crown);
      p.oy=y*(1+crown);
    }
    // Offsets average to zero, so the rest shape sits exactly on its centre of mass.
    shiftX=pts.reduce((s,p)=>s+p.ox,0)/N;
    shiftY=pts.reduce((s,p)=>s+p.oy,0)/N;
    for (const p of pts) {
      p.ox-=shiftX; p.oy-=shiftY; p.ol=Math.hypot(p.ox,p.oy)||1;
      p.th=Math.atan2(p.oy,p.ox);
      p.u??=0; p.uv??=0;
      p.lx=p.ox; p.ly=p.oy;
    }
    restArea=Math.abs(polygonArea(pts.map(p=>({x:p.ox,y:p.oy}))));
  }

  function polygonArea(list) {
    let a=0;
    for (let i=0;i<list.length;i++) {
      const p=list[i], q=list[(i+1)%list.length];
      a+=p.x*q.y-q.x*p.y;
    }
    return a/2;
  }

  // The rest shape turned by `a`, in pixels from the centre.
  function rest(p,a=angle) {
    const c=Math.cos(a), s=Math.sin(a);
    return [(p.lx*c-p.ly*s)*R,(p.lx*s+p.ly*c)*R];
  }

  // He is liquid, never still: the rim breathes in slow waves, the crown sways like the
  // Vex on the other pages, and ripples set off by hits run around the outline.
  function liveShape(h) {
    const t=clock;
    const wave=Math.sin(2.9*t), crest=Math.sin(1.8*t+1);
    for (let i=0;i<N;i++) {
      const p=pts[i], prev=pts[(i+N-1)%N], next=pts[(i+1)%N];
      // Ripples: a wave equation around the ring, so a dent travels and fades.
      p.uv+=((prev.u+next.u-2*p.u)*.45-p.u*.05)*h;
    }
    for (const p of pts) {
      p.uv*=Math.pow(.96,h);
      p.u=clamp(p.u+p.uv*h,-.32,.32);
      const breathe=1+.035*Math.sin(2.9*t+2*p.th)+.03*Math.sin(1.8*t+1-3*p.th)+p.u;
      const top=Math.max(0,-p.oy);
      p.lx=p.ox*breathe+top*(.1*wave);
      p.ly=p.oy*breathe-top*top*.06*crest;
    }
    // The live shape must stay centred on his centre of mass, or the shape constraint
    // itself would push him around like a sideways gravity.
    const mx=pts.reduce((s,p)=>s+p.lx,0)/N, my=pts.reduce((s,p)=>s+p.ly,0)/N;
    for (const p of pts) { p.lx-=mx; p.ly-=my; }
  }

  // A hit or a poke sends a ripple around the rim from the nearest point.
  function ripple(x,y,amount) {
    let best=0, bestD=Infinity;
    pts.forEach((p,i)=>{ const d=Math.hypot(p.x-x,p.y-y); if (d<bestD) { bestD=d; best=i; } });
    for (let k=-3;k<=3;k++) pts[(best+k+N)%N].uv+=amount*Math.exp(-k*k/4);
  }

  // Where the centre may go so the turned rest shape stays inside the page (plus slack).
  function bounds(a,slack=0) {
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for (const p of pts) {
      const [x,y]=rest(p,a);
      minX=Math.min(minX,x); maxX=Math.max(maxX,x);
      minY=Math.min(minY,y); maxY=Math.max(maxY,y);
    }
    return {x0:M-minX-slack,x1:W-M-maxX+slack,y0:M-minY-slack,y1:H-M-maxY+slack};
  }

  function floorY() { return H-M-R*Math.max(...pts.map(p=>p.oy)); }

  function place(x,y,vx=0,vy=0) {
    angle=0; spin=0;
    for (const p of pts) {
      p.x=p.px=x+p.ox*R;
      p.y=p.py=y+p.oy*R;
      p.vx=vx; p.vy=vy;
    }
    cx=x; cy=y;
  }

  function resize() {
    const box=root.getBoundingClientRect();
    if (!box.width) return;
    const oldW=W, oldH=H;
    let snapshot;
    if (oldW) {
      snapshot=document.createElement('canvas');
      snapshot.width=paintCanvas.width;
      snapshot.height=paintCanvas.height;
      snapshot.getContext('2d').drawImage(paintCanvas,0,0);
    }
    W=box.width; H=box.height; dpr=Math.min(2,devicePixelRatio||1);
    for (const c of [paintCanvas,bodyCanvas]) {
      c.width=Math.round(W*dpr);
      c.height=Math.round(H*dpr);
    }
    paint.setTransform(1,0,0,1,0,0);
    if (snapshot) paint.drawImage(snapshot,0,0,paintCanvas.width,paintCanvas.height);
    paint.setTransform(dpr,0,0,dpr,0,0);
    const oldR=R;
    R=clamp(Math.min(W,H)*.12,42,96);
    restShape();
    if (!oldW) return;
    const k=R/oldR;
    const b=bounds(angle);
    const nx=clamp(cx*W/oldW,b.x0,b.x1), ny=clamp(cy*H/oldH,b.y0,b.y1);
    for (const p of pts) {
      p.x=p.px=nx+(p.x-cx)*k;
      p.y=p.py=ny+(p.y-cy)*k;
    }
    cx=nx; cy=ny;
  }

  // Paint that stays on the page: a soft, rounded stain whose rim swells into a few lobes
  // that each throw a round drop, plus loose drops around it. No straight edges, no spikes.
  function splat(x,y,size,nx=0,ny=-1,color) {
    const fill=color||(Math.random()<.22?accents[Math.floor(Math.random()*accents.length)]:ink);
    // Flattened against the surface it hit: wide along it, short across it.
    const at=(a,r)=>{
      const along=Math.cos(a)*r*1.3, across=Math.sin(a)*r*.68;
      return {x:x-ny*along+nx*across, y:y+nx*along+ny*across};
    };
    // A few slow waves make the outline lumpy but always round.
    const waves=[2,3,5].map(f=>({f,phase:Math.random()*tau,amp:(.05+Math.random()*.07)*3/f}));
    // Lobes are smooth bell-shaped bulges of the rim itself, so they meet the stain
    // without any corner.
    const lobes=Array.from({length:1+Math.floor(Math.random()*3)},()=>({a:Math.random()*tau,amp:.28+Math.random()*.3,width:.2+Math.random()*.1}));
    const bulge=a=>lobes.reduce((sum,l)=>{
      const d=wrap(a-l.a);
      return sum+l.amp*Math.exp(-(d*d)/(2*l.width*l.width));
    },0);
    const rim=a=>size*(.82+waves.reduce((sum,w)=>sum+Math.sin(a*w.f+w.phase)*w.amp,0)+bulge(a));
    // Drawn solid on its own layer, then laid down once: overlaps inside one splat never
    // show darker seams.
    const layer=splatLayer();
    const g=layer.ctx;
    g.setTransform(dpr,0,0,dpr,0,0);
    g.clearRect(0,0,W,H);
    const n=48, outline=[];
    for (let k=0;k<n;k++) {
      const a=k/n*tau;
      outline.push(at(a,rim(a)));
    }
    g.fillStyle=fill;
    closedCurve(g,outline);
    g.fill();
    // Each lobe throws one round drop a little past its tip.
    for (const l of lobes) {
      const drop=at(l.a,rim(l.a)+size*(.12+Math.random()*.2));
      const r=size*(.08+Math.random()*.06);
      blob(g,drop.x,drop.y,r,r,0,fill);
    }
    for (let k=0;k<6;k++) {
      const spread=size*(1.35+Math.random()*1.3);
      const a=Math.atan2(-ny,-nx)+(Math.random()-.5)*2.6;
      const r=Math.max(1.5,size*(.05+Math.random()**2*.13));
      blob(g,x+Math.cos(a)*spread*1.1,y+Math.sin(a)*spread,r*1.12,r,a,fill);
    }
    paint.save();
    paint.setTransform(1,0,0,1,0,0);
    paint.globalAlpha=.88;
    paint.drawImage(layer.canvas,0,0);
    paint.restore();
  }

  let layerCache=null;
  function splatLayer() {
    const w=paintCanvas.width, h=paintCanvas.height;
    if (!layerCache || layerCache.canvas.width!==w || layerCache.canvas.height!==h) {
      const canvas=document.createElement('canvas');
      canvas.width=w; canvas.height=h;
      layerCache={canvas,ctx:canvas.getContext('2d')};
    }
    return layerCache;
  }

  function spray(x,y,speed,nx,ny,count) {
    for (let k=0;k<count;k++) {
      const a=Math.atan2(-ny,-nx)+(Math.random()-.5)*2;
      const s=speed*(.25+Math.random()*.4);
      flecks.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-1,r:R*(.04+Math.random()*.06),life:1});
    }
  }

  // Phones only, and only once the visitor has touched the page: browsers refuse (and
  // complain about) vibration before that.
  const pan=x=>W?(x/W)*2-1:0;

  function buzz(pattern) {
    if (!coarse() || !navigator.userActivation?.hasBeenActive) return;
    try { navigator.vibrate?.(pattern); } catch {}
  }

  function centroid() {
    let x=0,y=0;
    for (const p of pts) { x+=p.x; y+=p.y; }
    return [x/N,y/N];
  }

  // How far the drop has turned: the best-fit rotation of the rest shape onto the points.
  function measureAngle() {
    let dot=0, cross=0;
    for (const p of pts) {
      const rx=p.x-cx, ry=p.y-cy;
      dot+=p.lx*rx+p.ly*ry;
      cross+=p.lx*ry-p.ly*rx;
    }
    return Math.atan2(cross,dot);
  }

  function inside(x,y) {
    let hit=false;
    for (let i=0,j=N-1;i<N;j=i++) {
      const a=pts[i], b=pts[j];
      if ((a.y>y)!==(b.y>y) && x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x) hit=!hit;
    }
    return hit;
  }

  function anchor(part) {
    let x=(part.ax-shiftX)*R, y=(part.ay-shiftY)*R;
    const wave=Math.sin(clock*3);
    if (part.kind==='drop') { const side=part.ax<0?1:-1; x+=side*wave*R*.07; y+=side*wave*R*.11; }
    else if (part.kind==='eye') { x+=wave*R*.03; y+=-Math.abs(wave)*R*.02; }
    const c=Math.cos(angle), s=Math.sin(angle);
    return [cx+x*c-y*s, cy+x*s+y*c];
  }
  function partPos(part) { const [x,y]=anchor(part); return [x+part.dx,y+part.dy]; }

  function hitTest(x,y) {
    if (burst) return null;
    for (const part of parts) {
      if ([...grabs.values()].some(g=>g.part===part)) continue;
      const [px,py]=partPos(part);
      if (Math.hypot(x-px,y-py)<part.r*R*1.25+10) return {type:'part',part};
    }
    let best=-1, bestD=Infinity;
    pts.forEach((p,i)=>{
      const d=Math.hypot(x-p.x,y-p.y);
      if (d<bestD) { bestD=d; best=i; }
    });
    if (bestD<Math.max(22,R*.4) && Math.hypot(x-cx,y-cy)>R*.62) return {type:'pinch',index:best};
    if (inside(x,y)) {
      // Remember where he was held in his own frame, so he can swing around that spot.
      const c=Math.cos(-angle), s=Math.sin(-angle), dx=x-cx, dy=y-cy;
      return {type:'body',lx:dx*c-dy*s,ly:dx*s+dy*c};
    }
    return null;
  }

  function weights(index) {
    return pts.map((_,i)=>{
      const k=Math.min(Math.abs(i-index),N-Math.abs(i-index));
      return Math.exp(-k*k/(2*2.7*2.7));
    });
  }

  function tap() {
    if (burst) return;
    taps++;
    clearTimeout(tapTimer);
    tapTimer=setTimeout(()=>taps=0,650);
    squint=1;
    buzz(8);
    slime.blop(taps-1,pan(cx));
    // A poke squashes the drop along his own up-down axis; it springs back on its own.
    const swell=1+taps*.06, c=Math.cos(angle), s=Math.sin(angle);
    for (const p of pts) {
      const dx=p.x-cx, dy=p.y-cy;
      let lx=dx*c+dy*s, ly=-dx*s+dy*c;
      lx*=1+.1*swell; ly*=1-.16*swell;
      p.x=cx+lx*c-ly*s;
      p.y=cy+lx*s+ly*c;
    }
    for (const p of pts) p.uv+=(Math.random()-.5)*.06;
    for (const part of parts) part.vy+=part.kind==='eye'?-2:2;
    if (taps>=5) explode();
  }

  function explode() {
    taps=0;
    grabs.clear();
    hold=null;
    root.classList.remove('grabbing');
    burst={start:performance.now()};
    buzz([25,30,60]);
    slime.burst(pan(cx));
    splat(cx,cy+R*.3,R*.7,0,1,ink);
    for (const p of pts) {
      const dx=p.x-cx, dy=p.y-cy, d=Math.hypot(dx,dy)||1;
      const s=10+Math.random()*12;
      p.vx=dx/d*s+(Math.random()-.5)*6-gx*7;
      p.vy=dy/d*s+(Math.random()-.5)*6-gy*7;
      p.stained=false;
    }
    for (const part of parts) {
      const [px,py]=partPos(part);
      const a=Math.random()*tau;
      flecks.push({x:px,y:py,vx:Math.cos(a)*11,vy:Math.sin(a)*11-7,r:part.r*R*.6,life:1});
    }
  }

  function stepBurst(h,now) {
    const age=now-burst.start;
    const home=[W/2,floorY()];
    for (const p of pts) {
      if (age<1500) {
        p.vx+=G*gx*h; p.vy+=G*gy*h;
        p.x+=p.vx*h; p.y+=p.vy*h;
        const r=R*.16;
        const hit=(x,y,nx,ny)=>{ if (!p.stained) { splat(x,y,R*(.18+Math.random()*.22),nx,ny); slime.drip(pan(x)); } p.stained=true; };
        if (p.y>H-r) { hit(p.x,H-2,0,1); p.y=H-r; p.vy*=-.35; p.vx*=.7; }
        if (p.y<r) { hit(p.x,2,0,-1); p.y=r; p.vy*=-.35; p.vx*=.7; }
        if (p.x<r) { hit(2,p.y,-1,0); p.x=r; p.vx*=-.35; p.vy*=.7; }
        if (p.x>W-r) { hit(W-2,p.y,1,0); p.x=W-r; p.vx*=-.35; p.vy*=.7; }
      } else {
        // Every drop is pulled home along its own path, then they merge into one body.
        const u=clamp((age-1500-(p.ox+1.2)*90)/650,0,1);
        const pull=Math.max(u*u*(3-2*u)*.35,.04)*h;
        p.x+=(home[0]+p.ox*R-p.x)*pull;
        p.y+=(home[1]+p.oy*R-p.y)*pull;
        p.vx=p.vy=0;
      }
    }
    if (age>2500) {
      slime.merge(pan(home[0]));
      burst=null;
      pop=0;
      place(home[0],home[1],0,-3);
      for (const part of parts) { part.dx=part.dy=0; part.vx=0; part.vy=-4; }
    }
  }

  function step(h,now) {
    if (burst) { stepBurst(h,now); return; }
    clock+=h/60;
    liveShape(h);
    const [ox,oy]=[cx,cy];
    const list=[...grabs.values()];
    const body=list.find(g=>g.type==='body');
    const pinches=body?[]:list.filter(g=>g.type==='pinch');

    // 1. Predict: free flight under gravity, plus whatever a shaken phone threw at him.
    const kx=kickX*h, ky=kickY*h;
    for (const p of pts) {
      p.px=p.x; p.py=p.y;
      p.vx+=G*gx*h+kx; p.vy+=G*gy*h+ky;
      p.vx*=Math.pow(.998,h); p.vy*=Math.pow(.998,h);
      p.x+=p.vx*h; p.y+=p.vy*h;
    }
    for (const part of parts) { part.vx-=kx*.6; part.vy-=ky*.6; }
    [cx,cy]=centroid();

    // 2. How he is turned. Left alone he rights himself like a roly-poly toy, feet toward
    // gravity; held, he mostly swings.
    const measured=measureAngle();
    const towardUp=wrap(upright-measured);
    // Only something to push against lets him right himself; in the air he just tumbles.
    const settle=body?.002:pinches.length?.004:grounded?.013:.002;
    angle=measured+towardUp*settle*h;

    // 3. Where his frame is: carried by the hand, held still for a pinch, or free.
    let fx, fy;
    if (body) {
      const c=Math.cos(angle), s=Math.sin(angle);
      fx=body.x-(body.lx*c-body.ly*s);
      fy=body.y-(body.lx*s+body.ly*c);
      // Pressed into a wall he squashes a little, never flat.
      const b=bounds(angle,R*.22);
      fx=clamp(fx,b.x0,b.x1); fy=clamp(fy,b.y0,b.y1);
    } else if (pinches.length) {
      hold??={x:cx,y:cy};
      if (pinches.length>1) {
        // Held by two fingers he hangs between them, his belly sagging a little below.
        let tx=0, ty=0;
        for (const g of pinches) { const [rx,ry]=rest(pts[g.index]); tx+=(g.x-rx)/pinches.length; ty+=(g.y-ry)/pinches.length; }
        hold.x+=(tx+gx*R*.35-hold.x)*.12*h;
        hold.y+=(ty+gy*R*.35-hold.y)*.12*h;
      } else {
        hold.x+=G*gx*h*2; hold.y+=G*gy*h*2;
      }
      fx=hold.x; fy=hold.y;
    } else {
      hold=null;
      fx=cx; fy=cy;
    }

    // Pinches: each finger pulls its own stretch of the rim. Past the limit the strand is
    // taut and tows the whole drop.
    const off=pts.map(()=>[0,0,0]);
    for (const g of pinches) {
      g.w??=weights(g.index);
      const [rx,ry]=rest(pts[g.index]);
      let dx=g.x-(fx+rx), dy=g.y-(fy+ry);
      const len=Math.hypot(dx,dy), max=R*3.4;
      if (len>max) {
        hold.x+=dx/len*(len-max)*.15*h;
        hold.y+=dy/len*(len-max)*.15*h;
        dx*=max/len; dy*=max/len;
      }
      g.dx=dx; g.dy=dy;
      g.w.forEach((w,i)=>{ off[i][0]+=dx*w; off[i][1]+=dy*w; off[i][2]=Math.max(off[i][2],w); });
    }
    if (pinches.length) {
      const b=bounds(angle,R*.2);
      hold.x=clamp(hold.x,b.x0,b.x1); hold.y=clamp(hold.y,b.y0,b.y1);
      fx=hold.x; fy=hold.y;
    }

    // 4. Constraints, a few passes each substep.
    // In flight a drop draws out along its path and thins across it.
    const speed=Math.hypot(cvx,cvy), drawn=body||pinches.length?0:clamp((speed-3)*.012,0,.3);
    const ux=speed?cvx/speed:0, uy=speed?cvy/speed:0;
    const targets=pts.map(p=>{
      const [x,y]=rest(p);
      if (!drawn) return [x,y];
      const along=x*ux+y*uy, across=-x*uy+y*ux;
      const a=along*(1+drawn), b=across*(1-drawn*.5);
      return [a*ux-b*uy,a*uy+b*ux];
    });
    for (let pass=0;pass<3;pass++) {
      for (let i=0;i<N;i++) {
        const p=pts[i], w=off[i][2];
        const tx=fx+targets[i][0]+off[i][0], ty=fy+targets[i][1]+off[i][1];
        let k=.13+.47*w;
        if (body) {
          // Held like jelly: firm where the hand is, swinging more the farther away it is.
          const far=Math.hypot(p.ox*R-body.lx,p.oy*R-body.ly)/(R*2.2);
          k=clamp(.5-far*.42,.08,.5);
        }
        p.x+=(tx-p.x)*k*h;
        p.y+=(ty-p.y)*k*h;
        // Nothing may wander too far from its place unless it is being pulled.
        const dx=p.x-tx, dy=p.y-ty, d=Math.hypot(dx,dy), most=R*(w?.9+3*w:body?1.1:1);
        if (d>most) { p.x=tx+dx*most/d; p.y=ty+dy*most/d; }
      }
      for (const g of pinches) {
        const p=pts[g.index], [rx,ry]=targets[g.index];
        p.x=fx+rx+g.dx; p.y=fy+ry+g.dy;
      }
      // Neighbours share their deformation, so dents and bulges stay smooth.
      const dev=pts.map((p,i)=>[p.x-(fx+targets[i][0]),p.y-(fy+targets[i][1])]);
      for (let i=0;i<N;i++) {
        const a=dev[(i+N-1)%N], b=dev[(i+1)%N], s=(1-off[i][2])*.16;
        pts[i].x+=((a[0]+b[0])/2-dev[i][0])*s*h;
        pts[i].y+=((a[1]+b[1])/2-dev[i][1])*s*h;
      }
      // Keep the volume: a squashed drop bulges sideways instead of losing ink. The fix is
      // spread over the whole rim, so it holds even when part of him is pinned to a wall.
      [cx,cy]=centroid();
      let area=0, rim=0;
      for (let i=0;i<N;i++) {
        const p=pts[i], q=pts[(i+1)%N];
        area+=p.x*q.y-q.x*p.y;
        rim+=Math.hypot(q.x-p.x,q.y-p.y);
      }
      const push=clamp((restArea*R*R-Math.abs(area/2))/Math.max(rim,1),-R*.2,R*.2)*.7;
      const c=Math.cos(angle), s=Math.sin(angle);
      for (let i=0;i<N;i++) {
        const p=pts[i], prev=pts[(i+N-1)%N], next=pts[(i+1)%N];
        let nx=next.y-prev.y, ny=prev.x-next.x;
        const l=Math.hypot(nx,ny)||1;
        if (nx*(p.x-cx)+ny*(p.y-cy)<0) { nx=-nx; ny=-ny; }
        p.x+=nx/l*push; p.y+=ny/l*push;
        // No point may cross to the far side of the centre: he squashes but never folds.
        const ux=(p.ox*c-p.oy*s)/p.ol, uy=(p.ox*s+p.oy*c)/p.ol;
        const reach=(p.x-cx)*ux+(p.y-cy)*uy, least=p.ol*R*.3;
        if (reach<least) { p.x+=ux*(least-reach); p.y+=uy*(least-reach); }
      }
      for (const p of pts) {
        p.x=clamp(p.x,M,W-M);
        p.y=clamp(p.y,M,H-M);
      }
    }

    // 5. Velocity is how far each point actually travelled; walls give some of it back
    // and rub away some of the sliding.
    for (const p of pts) {
      const ivx=p.vx, ivy=p.vy;
      p.vx=clamp((p.x-p.px)/h,-50,50);
      p.vy=clamp((p.y-p.py)/h,-50,50);
      // Only a fresh impact bounces. A point that was already touching (pressed there by
      // the hand or resting) just stays in contact, so squeezing him against a wall does
      // not wind up a slingshot.
      if (p.y>=H-M-.01 && ivy>0) { p.vy=p.py<H-M-.5?-ivy*bounce(ivy):Math.min(p.vy,0); p.vx*=gy>.3?.86:.95; wallHit('floor',p.x,H-1,ivy,0,1,now); }
      if (p.y<=M+.01 && ivy<0) { p.vy=p.py>M+.5?-ivy*bounce(ivy):Math.max(p.vy,0); p.vx*=gy<-.3?.86:.95; wallHit('top',p.x,1,-ivy,0,-1,now); }
      if (p.x<=M+.01 && ivx<0) { p.vx=p.px>M+.5?-ivx*bounce(ivx):Math.max(p.vx,0); p.vy*=gx<-.3?.86:.95; wallHit('left',1,p.y,-ivx,-1,0,now); }
      if (p.x>=W-M-.01 && ivx>0) { p.vx=p.px<W-M-.5?-ivx*bounce(ivx):Math.min(p.vx,0); p.vy*=gx>.3?.86:.95; wallHit('right',W-1,p.y,ivx,1,0,now); }
    }
    // Internal friction. The wobble (each point's motion apart from the whole drop's
    // travel and turn) dies out over about a second, and touching a surface also rubs
    // away his spin, so he rocks a little and settles instead of rolling off.
    [cx,cy]=centroid();
    let vmx=0, vmy=0, touching=false;
    for (const p of pts) {
      vmx+=p.vx/N; vmy+=p.vy/N;
      if (p.x<=M+.5 || p.x>=W-M-.5 || p.y<=M+.5 || p.y>=H-M-.5) touching=true;
    }
    let num=0, den=0;
    for (const p of pts) {
      const rx=p.x-cx, ry=p.y-cy;
      num+=rx*(p.vy-vmy)-ry*(p.vx-vmx);
      den+=rx*rx+ry*ry;
    }
    const omega=den?num/den:0;
    grounded=touching;
    const keep=Math.pow(.955,h), keepSpin=Math.pow(touching&&!body?.9:.997,h);
    // Static friction: resting on something, a creep slower than this sticks, so his
    // breathing never turns into walking.
    if (touching && !list.length && Math.hypot(vmx,vmy)<.9) {
      const stick=Math.pow(.6,h);
      for (const p of pts) { p.vx-=vmx*(1-stick); p.vy-=vmy*(1-stick); }
      vmx*=stick; vmy*=stick;
    }
    for (const p of pts) {
      const rx=p.x-cx, ry=p.y-cy;
      const sx=vmx-omega*ry*keepSpin, sy=vmy+omega*rx*keepSpin;
      p.vx=sx+(p.vx-(vmx-omega*ry))*keep;
      p.vy=sy+(p.vy-(vmy+omega*rx))*keep;
    }
    const turned=measureAngle();
    spin=wrap(turned-angle)/h;
    angle=turned;

    // 6. Secondary motion: the parts lag a little behind the body, then catch up.
    const bvx=(cx-ox)/h, bvy=(cy-oy)/h;
    const ax=bvx-cvx, ay=bvy-cvy;
    cvx=bvx; cvy=bvy;
    // Being whirled around makes him dizzy.
    dizzy=clamp(dizzy+Math.max(0,Math.abs(spin)-.06)*.05*h+Math.max(0,Math.hypot(ax,ay)-6)*.004*h,0,1.4);
    for (const part of parts) {
      const held=list.find(g=>g.part===part);
      if (held) {
        const [axp,ayp]=anchor(part);
        let dx=held.x-axp, dy=held.y-ayp;
        const len=Math.hypot(dx,dy), max=R*(part.kind==='eye'?2.6:3.4);
        if (len>max) { dx*=max/len; dy*=max/len; }
        part.vx=(dx-part.dx)/h; part.vy=(dy-part.dy)/h;
        part.dx=dx; part.dy=dy;
        continue;
      }
      const k=part.kind==='eye'?.2:.14;
      part.vx=(part.vx-part.dx*k*h-clamp(ax,-8,8)*.35)*Math.pow(.8,h);
      part.vy=(part.vy-part.dy*k*h-clamp(ay,-8,8)*.35)*Math.pow(.8,h);
      part.dx+=part.vx*h; part.dy+=part.vy*h;
      const lag=Math.hypot(part.dx,part.dy), most=R*.5;
      if (lag>most) { part.dx*=most/lag; part.dy*=most/lag; }
    }
  }

  // Soft hits just land; only a real slam bounces back.
  function bounce(v) { return .45*clamp((Math.abs(v)-2.5)/6,0,1); }

  function wallHit(side,x,y,speed,nx,ny,now) {
    if (speed<6 || now-lastHit[side]<180) return;
    lastHit[side]=now;
    ripple(x,y,-clamp(speed*.008,.02,.12));
    slime.splat((speed-5)/25,pan(x));
    if (speed<7) return;
    splat(x,y,clamp(speed*R*.035,R*.22,R*.9),nx,ny);
    spray(x,y,speed,nx,ny,Math.round(clamp(speed/2.5,3,9)));
    if (speed>11) buzz(Math.round(clamp(speed*.8,10,35)));
  }

  function stepFlecks(dt) {
    for (const f of flecks) {
      f.vx+=.5*gx*dt; f.vy+=.5*gy*dt;
      f.x+=f.vx*dt; f.y+=f.vy*dt;
      if (f.y>H-2 || f.x<2 || f.x>W-2 || f.y<2) {
        splat(clamp(f.x,2,W-2),clamp(f.y,2,H-2),f.r*1.6,f.x<2?-1:f.x>W-2?1:0,f.y>H-2?1:f.y<2?-1:0);
        slime.drip(pan(f.x));
        f.life=0;
      }
    }
    for (let i=flecks.length-1;i>=0;i--) if (flecks[i].life<=0) flecks.splice(i,1);
  }

  function drawEye(part,index,x,y,ex,ey,lid,now) {
    const r=part.r*R;
    const rx=r*.82, ry=r*1.18*lid;
    const pulled=Math.hypot(ex-x,ey-y);
    if (pulled>r*.25) {
      // The white is pulled out like taffy; the pupil rides on the tip.
      strand(ctx,x,y,rx*clamp(1-pulled/(R*3),.35,1),ex,ey,rx*.92,'#fff');
    }
    blob(ctx,ex,ey,rx,ry,angle,'#fff');
    if (lid<.15) return;
    let lx, ly;
    const swirl=clamp((dizzy-.3)/.5,0,1);
    if (swirl>0) {
      // Dizzy: the pupils roll around, each eye the other way.
      const a=now*.011*(index?1:-1)+index*Math.PI;
      lx=Math.cos(a)*r*.32*swirl; ly=Math.sin(a)*r*.38*swirl;
    } else if (pointer && pointer.inside) {
      const dx=pointer.x-ex, dy=pointer.y-ey, d=Math.max(1,Math.hypot(dx,dy));
      lx=dx/d*r*.34; ly=dy/d*r*.42;
    } else {
      lx=clamp(cvx*.5,-r*.34,r*.34); ly=clamp(cvy*.5,-r*.4,r*.4);
    }
    const c=Math.cos(angle), s=Math.sin(angle);
    blob(ctx,ex+lx,ey+ly*lid,r*.42,r*.62*lid,angle);
    const hx=r*.14, hy=-r*.24*lid;
    blob(ctx,ex+lx+hx*c-hy*s,ey+ly*lid+hx*s+hy*c,r*.11,r*.13*lid,angle,'#fff');
  }

  function draw(now) {
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,W,H);
    for (const f of flecks) {
      const sp=Math.hypot(f.vx,f.vy);
      blob(ctx,f.x,f.y,f.r*(1+sp*.05),f.r,Math.atan2(f.vy,f.vx));
    }
    if (burst) {
      const merge=clamp((now-burst.start-2050)/400,0,1);
      if (merge>0) {
        ctx.globalAlpha=merge*merge*(3-2*merge);
        ctx.fillStyle=ink;
        closedCurve(ctx,pts);
        ctx.fill();
        ctx.globalAlpha=1;
      }
      for (const p of pts) {
        const sp=Math.hypot(p.vx,p.vy);
        blob(ctx,p.x,p.y,R*.16*(1+sp*.04),R*.16,Math.atan2(p.vy,p.vx));
      }
      return;
    }
    pop+=(1-pop)*.2;
    // Feet and drops first, so the body covers the roots of their strands.
    for (const part of parts) {
      if (part.kind==='eye') continue;
      const [ax,ay]=anchor(part);
      const [px,py]=partPos(part);
      const r=part.r*R*pop;
      const len=Math.hypot(px-ax,py-ay);
      if (len>r*.4) {
        // Volume is kept: the longer the strand, the thinner it gets.
        const thin=clamp(R*1.2/(len+R*1.2),.3,1);
        strand(ctx,ax,ay,r*.8*thin+1,px,py,part.kind==='foot'?r*.95:r,ink);
      }
      if (part.kind==='foot') blob(ctx,px,py,r*1.15,r*.62,angle);
      else blob(ctx,px,py,r,r*1.3,Math.hypot(part.vx,part.vy)>.5?Math.atan2(part.vy,part.vx)+Math.PI/2:angle);
    }
    ctx.fillStyle=ink;
    closedCurve(ctx,pts);
    ctx.fill();
    // Under a finger the pulled ink gathers into a round drop, never a sharp point.
    for (const g of grabs.values()) {
      if (g.type!=='pinch') continue;
      const p=pts[g.index], pull=Math.hypot(g.dx||0,g.dy||0);
      const r=R*clamp(.12+pull/(R*14),.12,.3);
      blob(ctx,p.x,p.y,r,r);
    }
    if (now>nextBlink) { blink=1; nextBlink=now+2600+Math.random()*3200; }
    blink=Math.max(0,blink-.12);
    squint=Math.max(0,squint-.08);
    const lid=clamp(Math.abs(blink-.5)*2,.06,1)*(1-squint*.75)*pop;
    parts.filter(p=>p.kind==='eye').forEach((part,i)=>drawEye(part,i,...anchor(part),...partPos(part),lid,now));
  }

  function loop(now) {
    if (!alive) return;
    if (!root.isConnected) { destroy(); return; }
    const dt=clamp((now-(lastTime||now))/16.67,.2,2);
    lastTime=now;
    if (W) {
      // Substeps keep fast throws from tunnelling through the walls.
      for (let k=0;k<4;k++) step(dt/4,now);
      kickX=kickY=0;
      dizzy=Math.max(0,dizzy-.006*dt);
      stepFlecks(dt);
      draw(now);
    }
    frame=requestAnimationFrame(loop);
  }

  // Phone sensors. Tilt turns gravity; a shake throws him the other way, as anything loose
  // inside a shaken box would go.
  const turn=()=>((screen.orientation?.angle ?? window.orientation ?? 0)*Math.PI/180);
  function toScreen(x,y) {
    const a=turn(), c=Math.cos(a), s=Math.sin(a);
    return [x*c+y*s,-x*s+y*c];
  }
  function onTilt(event) {
    if (event.beta==null || event.gamma==null) return;
    const b=event.beta*Math.PI/180, g=event.gamma*Math.PI/180;
    // Gravity seen in the screen's own plane: full when upright, nearly gone when flat.
    const [sx,sy]=toScreen(Math.sin(g)*Math.cos(b),Math.sin(b));
    gx+=(sx-gx)*.25; gy+=(sy-gy)*.25;
    if (Math.hypot(gx,gy)>.35) upright=Math.atan2(-gx,gy);
  }
  function onShake(event) {
    const a=event.acceleration;
    if (a?.x==null) return;
    // Device x points right and y points up the screen; ours points down.
    let [sx,sy]=toScreen(a.x,-a.y);
    const size=Math.hypot(sx,sy);
    if (size<2.2) return;
    const k=Math.min(size,40)/size*.55;
    kickX-=sx*k; kickY-=sy*k;
    dizzy=Math.min(1.4,dizzy+size*.002);
  }
  if (coarse()) {
    addEventListener('deviceorientation',onTilt);
    addEventListener('devicemotion',onShake);
  }

  function local(event) {
    const box=bodyCanvas.getBoundingClientRect();
    return {x:event.clientX-box.left,y:event.clientY-box.top,inside:true};
  }
  bodyCanvas.addEventListener('pointerdown',event=>{
    pointer=local(event);
    if (grabs.size>=2) return;
    const hit=hitTest(pointer.x,pointer.y);
    if (!hit) return;
    // A second finger may stretch another part, but the drop is carried by one hand.
    if (hit.type==='body' && grabs.size) return;
    if ([...grabs.values()].some(g=>g.type==='body')) return;
    event.preventDefault();
    try { bodyCanvas.setPointerCapture(event.pointerId); } catch {}
    root.classList.add('grabbing','touched');
    hit.x=pointer.x; hit.y=pointer.y;
    hit.down={x:pointer.x,y:pointer.y,time:performance.now()};
    grabs.set(event.pointerId,hit);
    buzz(6);
    askMotion();
    slime.squelch(pan(pointer.x));
  });
  bodyCanvas.addEventListener('pointermove',event=>{
    pointer=local(event);
    const g=grabs.get(event.pointerId);
    if (g) {
      g.x=pointer.x; g.y=pointer.y;
      // A sticky creak while a part or the rim is being drawn out.
      if (g.type!=='body') {
        const pull=g.type==='pinch'?Math.hypot(g.dx||0,g.dy||0):Math.hypot(g.part.dx,g.part.dy);
        if (pull>R*.4 && Math.hypot(event.movementX||0,event.movementY||0)>3) slime.stretch(clamp(pull/(R*3),0,1),pan(g.x));
      }
    }
    else if (!grabs.size) root.classList.toggle('can-grab',!!hitTest(pointer.x,pointer.y));
  });
  function release(event) {
    askMotion();
    const g=grabs.get(event.pointerId);
    if (!g) return;
    grabs.delete(event.pointerId);
    if (!grabs.size) root.classList.remove('grabbing');
    const held=performance.now()-g.down.time;
    const moved=Math.hypot(g.x-g.down.x,g.y-g.down.y);
    if (moved<8 && held<260) { tap(); return; }
    // The spot he was held at snaps back in; inward, so it never kicks off a surface.
    ripple(g.x,g.y,-.06);
    const pull=g.type==='pinch'?Math.hypot(g.dx||0,g.dy||0):g.type==='part'?Math.hypot(g.part.dx,g.part.dy):0;
    slime.snap(clamp(pull/(R*3),0,1),pan(g.x));
    if (g.type==='pinch' && g.w) {
      // Let go gently: the stretched part springs back with a wobble, not a whip.
      g.w.forEach((w,i)=>{ pts[i].vx*=1-.7*w; pts[i].vy*=1-.7*w; });
    }
  }
  bodyCanvas.addEventListener('pointerup',release);
  bodyCanvas.addEventListener('pointercancel',release);
  bodyCanvas.addEventListener('pointerleave',()=>{ if (!grabs.size && pointer) pointer.inside=false; });
  root.querySelector('.vex-clean').addEventListener('click',()=>{ askMotion(); paint.clearRect(0,0,W,H); });

  const observer=new ResizeObserver(resize);
  observer.observe(root);
  function destroy() {
    alive=false;
    cancelAnimationFrame(frame);
    observer.disconnect();
    clearTimeout(tapTimer);
    removeEventListener('deviceorientation',onTilt);
    removeEventListener('devicemotion',onShake);
  }
  // launch: where a Vex thrown from another page enters, in viewport pixels per frame.
  function start(launch) {
    resize();
    if (!W) return;
    if (launch) {
      root.classList.add('touched');
      const b=bounds(0);
      place(clamp(launch.x,b.x0,b.x1),clamp(launch.y,b.y0,b.y1),clamp(launch.vx,-45,45),clamp(launch.vy,-45,45));
    } else place(W/2,floorY());
    draw(performance.now());
    lastTime=0;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(loop);
  }
  // Where the ink transition grows from or drains into, in page coordinates.
  bodyCanvas.vexPoint=()=>{
    const box=bodyCanvas.getBoundingClientRect();
    return {x:box.left+cx,y:box.top+cy,bw:R*2.36};
  };
  void reduced;
  return {root,start,destroy};
}
