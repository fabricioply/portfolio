// "Interaja com o Vex": a full-page soft-body toy.
// The body is a ring of points solved with position-based dynamics: every substep the
// points move freely, then constraints pull them back toward the rest shape, keep the
// area, forbid folding and keep them inside the page. Velocities are derived from how
// far the points really moved, so shaking or slamming it can never blow the body up.

const ink = '#111';
const tau = Math.PI*2;
const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
const accents = ['#df8718','#3758ff','#9a43f4','#ff681c','#999fff'];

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

export function vexLab(reduced) {
  const root=document.createElement('section');
  root.className='vex-lab';
  root.setAttribute('aria-label','Interaja com o Vex');
  root.innerHTML=`
    <canvas class="vex-paint" aria-hidden="true"></canvas>
    <canvas class="vex-body" role="img" aria-label="Vex, uma gota de tinta com olhos. Dá pra esticar, arrastar e arremessar."></canvas>
    <p class="vex-hint">Estique, arraste e arremesse o Vex. Cinco toques seguidos e ele explode.</p>
    <button type="button" class="vex-clean">Limpar a tinta</button>`;
  const paintCanvas=root.querySelector('.vex-paint');
  const bodyCanvas=root.querySelector('.vex-body');
  const paint=paintCanvas.getContext('2d');
  const ctx=bodyCanvas.getContext('2d');

  const N=32, G=.62, M=3;
  let W=0, H=0, R=70, dpr=1, frame=0, alive=true, lastTime=0;
  const pts=[];
  const flecks=[];
  let cx=0, cy=0, cvx=0, cvy=0, shiftX=0, shiftY=0, restArea=1;
  let grab=null, pointer=null, blink=0, nextBlink=0, squint=0;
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
    for (const p of pts) { p.ox-=shiftX; p.oy-=shiftY; }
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

  function floorY() { return H-M-R*Math.max(...pts.map(p=>p.oy)); }

  function place(x,y,vx=0,vy=0) {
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
    const nx=clamp(cx*W/oldW,R*1.3,W-R*1.3), ny=Math.min(cy*H/oldH,floorY());
    for (const p of pts) {
      p.x=p.px=nx+(p.x-cx)*k;
      p.y=p.py=ny+(p.y-cy)*k;
    }
    cx=nx; cy=ny;
  }

  // Paint that stays on the page: a soft, rounded stain with a few fingers of ink that
  // end in round drops, plus loose drops around it. No straight edges, no spikes.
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
      const d=Math.atan2(Math.sin(a-l.a),Math.cos(a-l.a));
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

  function centroid() {
    let x=0,y=0;
    for (const p of pts) { x+=p.x; y+=p.y; }
    return [x/N,y/N];
  }

  function inside(x,y) {
    let hit=false;
    for (let i=0,j=N-1;i<N;j=i++) {
      const a=pts[i], b=pts[j];
      if ((a.y>y)!==(b.y>y) && x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x) hit=!hit;
    }
    return hit;
  }

  function anchor(part) { return [cx+(part.ax-shiftX)*R, cy+(part.ay-shiftY)*R]; }
  function partPos(part) { const [x,y]=anchor(part); return [x+part.dx,y+part.dy]; }

  function hitTest(x,y) {
    if (burst) return null;
    for (const part of parts) {
      const [px,py]=partPos(part);
      if (Math.hypot(x-px,y-py)<part.r*R*1.25+10) return {type:'part',part};
    }
    let best=-1, bestD=Infinity;
    pts.forEach((p,i)=>{
      const d=Math.hypot(x-p.x,y-p.y);
      if (d<bestD) { bestD=d; best=i; }
    });
    if (bestD<Math.max(22,R*.4) && Math.hypot(x-cx,y-cy)>R*.62) return {type:'pinch',index:best};
    if (inside(x,y)) return {type:'body',offX:x-cx,offY:y-cy};
    return null;
  }

  function weights(index) {
    return pts.map((_,i)=>{
      const k=Math.min(Math.abs(i-index),N-Math.abs(i-index));
      return Math.exp(-k*k/(2*2.2*2.2));
    });
  }

  function tap() {
    if (burst) return;
    taps++;
    clearTimeout(tapTimer);
    tapTimer=setTimeout(()=>taps=0,650);
    squint=1;
    // A poke squashes the drop down and out; it springs back on its own.
    const swell=1+taps*.06;
    for (const p of pts) {
      p.x+=(p.x-cx)*.1*swell;
      p.y+=(cy-p.y)*.16*swell+R*.06;
    }
    for (const part of parts) part.vy+=part.kind==='eye'?-2:2;
    if (taps>=5) explode();
  }

  function explode() {
    taps=0;
    grab=null;
    root.classList.remove('grabbing');
    burst={start:performance.now()};
    splat(cx,cy+R*.3,R*.7,0,1,ink);
    for (const p of pts) {
      const dx=p.x-cx, dy=p.y-cy, d=Math.hypot(dx,dy)||1;
      const s=10+Math.random()*12;
      p.vx=dx/d*s+(Math.random()-.5)*6;
      p.vy=dy/d*s-7-Math.random()*6;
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
        p.vy+=G*h;
        p.x+=p.vx*h; p.y+=p.vy*h;
        const r=R*.16;
        const hit=(x,y,nx,ny)=>{ if (!p.stained) splat(x,y,R*(.18+Math.random()*.22),nx,ny); p.stained=true; };
        if (p.y>H-r) { hit(p.x,H-2,0,1); p.y=H-r; p.vy*=-.35; p.vx*=.7; }
        if (p.y<r) { hit(p.x,2,0,-1); p.y=r; p.vy*=-.35; }
        if (p.x<r) { hit(2,p.y,-1,0); p.x=r; p.vx*=-.35; }
        if (p.x>W-r) { hit(W-2,p.y,1,0); p.x=W-r; p.vx*=-.35; }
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
      burst=null;
      pop=0;
      place(home[0],home[1],0,-3);
      for (const part of parts) { part.dx=part.dy=0; part.vx=0; part.vy=-4; }
    }
  }

  function step(h,now) {
    if (burst) { stepBurst(h,now); return; }
    const [ox,oy]=[cx,cy];
    const held=grab && pointer;

    // 1. Predict: free flight under gravity.
    for (const p of pts) {
      p.px=p.x; p.py=p.y;
      p.vy+=G*h;
      p.vx*=Math.pow(.998,h); p.vy*=Math.pow(.998,h);
      p.x+=p.vx*h; p.y+=p.vy*h;
    }

    // 2. Where the body's frame is: carried by the hand, held for a pinch, or free.
    let fx, fy, w=null, gx=0, gy=0;
    [cx,cy]=centroid();
    if (held && grab.type==='body') {
      fx=pointer.x-grab.offX; fy=pointer.y-grab.offY;
    } else if (held && grab.type==='pinch') {
      grab.fx??=cx; grab.fy??=cy;
      w=grab.w||(grab.w=weights(grab.index));
      const g=pts[grab.index];
      gx=pointer.x-(grab.fx+g.ox*R); gy=pointer.y-(grab.fy+g.oy*R);
      const len=Math.hypot(gx,gy), max=R*3.4;
      if (len>max) {
        // Past the limit the strand is taut and tows the whole drop.
        grab.fx+=gx/len*(len-max)*.15*h;
        grab.fy+=gy/len*(len-max)*.15*h;
        gx*=max/len; gy*=max/len;
      }
      grab.fy=Math.min(grab.fy+G*h*2,floorY());
      fx=grab.fx; fy=grab.fy;
    } else {
      fx=cx; fy=cy;
    }

    // 3. Constraints, a few passes each substep.
    const carried=held && grab.type==='body';
    const stiff=.2;
    for (let pass=0;pass<2;pass++) {
      for (let i=0;i<N;i++) {
        const p=pts[i];
        let tx=fx+p.ox*R, ty=fy+p.oy*R;
        let k=stiff;
        if (w) { tx+=gx*w[i]; ty+=gy*w[i]; k=stiff+(.6-stiff)*w[i]; }
        if (carried) {
          // Held like jelly: firm where the hand is, swinging more the farther away it is.
          const far=Math.hypot(p.ox*R-grab.offX,p.oy*R-grab.offY)/(R*2.2);
          k=clamp(.5-far*.42,.08,.5);
        }
        p.x+=(tx-p.x)*k*h;
        p.y+=(ty-p.y)*k*h;
        // Nothing may wander too far from its place unless it is being pulled.
        const dx=p.x-tx, dy=p.y-ty, d=Math.hypot(dx,dy), most=R*(w?.9+3*w[i]:carried?1.25:.9);
        if (d>most) { p.x=tx+dx*most/d; p.y=ty+dy*most/d; }
      }
      if (w) {
        const g=pts[grab.index];
        g.x=fx+g.ox*R+gx; g.y=fy+g.oy*R+gy;
      }
      // Neighbours share their deformation, so dents and bulges stay smooth.
      const dev=pts.map(p=>[p.x-(fx+p.ox*R),p.y-(fy+p.oy*R)]);
      for (let i=0;i<N;i++) {
        const a=dev[(i+N-1)%N], b=dev[(i+1)%N], s=w?(1-w[i])*.22:.22;
        pts[i].x+=((a[0]+b[0])/2-dev[i][0])*s*h;
        pts[i].y+=((a[1]+b[1])/2-dev[i][1])*s*h;
      }
      // Keep the area: a squashed drop bulges sideways instead of losing ink.
      [cx,cy]=centroid();
      const area=Math.abs(polygonArea(pts)), target=restArea*R*R;
      const push=clamp((target-area)/(R*tau*1.1),-R*.08,R*.08)*.5;
      for (let i=0;i<N;i++) {
        const p=pts[i], prev=pts[(i+N-1)%N], next=pts[(i+1)%N];
        let nx=next.y-prev.y, ny=prev.x-next.x;
        const l=Math.hypot(nx,ny)||1;
        if (nx*(p.x-cx)+ny*(p.y-cy)<0) { nx=-nx; ny=-ny; }
        p.x+=nx/l*push; p.y+=ny/l*push;
        // No point may cross to the far side of the centre: it squashes but never folds.
        const ol=Math.hypot(p.ox,p.oy)||1, ux=p.ox/ol, uy=p.oy/ol;
        const reach=(p.x-cx)*ux+(p.y-cy)*uy, least=ol*R*.3;
        if (reach<least) { p.x+=ux*(least-reach); p.y+=uy*(least-reach); }
      }
      for (const p of pts) {
        p.x=clamp(p.x,M,W-M);
        p.y=clamp(p.y,M,H-M);
      }
    }

    // 4. Velocity is how far each point actually travelled; walls give some of it back.
    for (const p of pts) {
      const ivx=p.vx, ivy=p.vy;
      p.vx=clamp((p.x-p.px)/h,-60,60);
      p.vy=clamp((p.y-p.py)/h,-60,60);
      if (p.y>=H-M-.01 && ivy>0) { p.vy=-ivy*.42; p.vx*=.86; wallHit('floor',p.x,H-1,ivy,0,1,now); }
      if (p.y<=M+.01 && ivy<0) { p.vy=-ivy*.42; wallHit('top',p.x,1,-ivy,0,-1,now); }
      if (p.x<=M+.01 && ivx<0) { p.vx=-ivx*.42; wallHit('left',1,p.y,-ivx,-1,0,now); }
      if (p.x>=W-M-.01 && ivx>0) { p.vx=-ivx*.42; wallHit('right',W-1,p.y,ivx,1,0,now); }
    }
    [cx,cy]=centroid();

    // 5. Secondary motion: the parts lag a little behind the body, then catch up.
    const bvx=(cx-ox)/h, bvy=(cy-oy)/h;
    const ax=bvx-cvx, ay=bvy-cvy;
    cvx=bvx; cvy=bvy;
    for (const part of parts) {
      if (held && grab.type==='part' && grab.part===part) {
        const [axp,ayp]=anchor(part);
        let dx=pointer.x-axp, dy=pointer.y-ayp;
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

  function wallHit(side,x,y,speed,nx,ny,now) {
    if (speed<7 || now-lastHit[side]<180) return;
    lastHit[side]=now;
    splat(x,y,clamp(speed*R*.035,R*.22,R*.9),nx,ny);
    spray(x,y,speed,nx,ny,Math.round(clamp(speed/2.5,3,9)));
  }

  function stepFlecks(dt) {
    for (const f of flecks) {
      f.vy+=.5*dt;
      f.x+=f.vx*dt; f.y+=f.vy*dt;
      if (f.y>H-2 || f.x<2 || f.x>W-2 || f.y<2) {
        splat(clamp(f.x,2,W-2),clamp(f.y,2,H-2),f.r*1.6,f.x<2?-1:f.x>W-2?1:0,f.y>H-2?1:f.y<2?-1:0);
        f.life=0;
      }
    }
    for (let i=flecks.length-1;i>=0;i--) if (flecks[i].life<=0) flecks.splice(i,1);
  }

  function drawEye(part,x,y,ex,ey,lid) {
    const r=part.r*R;
    const rx=r*.82, ry=r*1.18*lid;
    const pulled=Math.hypot(ex-x,ey-y);
    if (pulled>r*.25) {
      // The white is pulled out like taffy; the pupil rides on the tip.
      strand(ctx,x,y,rx*clamp(1-pulled/(R*3),.35,1),ex,ey,rx*.92,'#fff');
    }
    blob(ctx,ex,ey,rx,ry,0,'#fff');
    if (lid<.15) return;
    let lx, ly;
    if (pointer && pointer.inside) {
      const dx=pointer.x-ex, dy=pointer.y-ey, d=Math.max(1,Math.hypot(dx,dy));
      lx=dx/d*r*.34; ly=dy/d*r*.42;
    } else {
      lx=clamp(cvx*.5,-r*.34,r*.34); ly=clamp(cvy*.5,-r*.4,r*.4);
    }
    blob(ctx,ex+lx,ey+ly*lid,r*.42,r*.62*lid);
    blob(ctx,ex+lx+r*.14,ey+(ly-r*.24)*lid,r*.11,r*.13*lid,0,'#fff');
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
      if (part.kind==='foot') blob(ctx,px,py,r*1.15,r*.62,0);
      else blob(ctx,px,py,r,r*1.3,Math.atan2(part.vy,part.vx));
    }
    ctx.fillStyle=ink;
    closedCurve(ctx,pts);
    ctx.fill();
    if (now>nextBlink) { blink=1; nextBlink=now+2600+Math.random()*3200; }
    blink=Math.max(0,blink-.12);
    squint=Math.max(0,squint-.08);
    const lid=clamp(Math.abs(blink-.5)*2,.06,1)*(1-squint*.75)*pop;
    for (const part of parts) {
      if (part.kind==='eye') drawEye(part,...anchor(part),...partPos(part),lid);
    }
  }

  function loop(now) {
    if (!alive) return;
    if (!root.isConnected) { destroy(); return; }
    const dt=clamp((now-(lastTime||now))/16.67,.2,2);
    lastTime=now;
    if (W) {
      // Substeps keep fast throws from tunnelling through the walls.
      for (let k=0;k<4;k++) step(dt/4,now);
      stepFlecks(dt);
      draw(now);
    }
    frame=requestAnimationFrame(loop);
  }

  function local(event) {
    const box=bodyCanvas.getBoundingClientRect();
    return {x:event.clientX-box.left,y:event.clientY-box.top,inside:true};
  }
  bodyCanvas.addEventListener('pointerdown',event=>{
    if (!event.isPrimary) return;
    pointer=local(event);
    const hit=hitTest(pointer.x,pointer.y);
    grab=hit;
    if (!hit) return;
    event.preventDefault();
    try { bodyCanvas.setPointerCapture(event.pointerId); } catch {}
    root.classList.add('grabbing','touched');
    grab.down={x:pointer.x,y:pointer.y,time:performance.now()};
  });
  bodyCanvas.addEventListener('pointermove',event=>{
    if (!event.isPrimary) return;
    pointer=local(event);
    if (!grab) root.classList.toggle('can-grab',!!hitTest(pointer.x,pointer.y));
  });
  function release() {
    if (!grab) return;
    const held=performance.now()-grab.down.time;
    const moved=Math.hypot(pointer.x-grab.down.x,pointer.y-grab.down.y);
    const was=grab;
    grab=null;
    root.classList.remove('grabbing');
    if (moved<8 && held<260) { tap(); return; }
    if (was.type==='pinch') {
      // Let go gently: the stretched part springs back with a wobble, not a whip.
      weights(was.index).forEach((w,i)=>{ pts[i].vx*=1-.7*w; pts[i].vy*=1-.7*w; });
    }
  }
  bodyCanvas.addEventListener('pointerup',release);
  bodyCanvas.addEventListener('pointercancel',release);
  bodyCanvas.addEventListener('pointerleave',()=>{ if (!grab && pointer) pointer.inside=false; });
  root.querySelector('.vex-clean').addEventListener('click',()=>paint.clearRect(0,0,W,H));

  const observer=new ResizeObserver(resize);
  observer.observe(root);
  function destroy() {
    alive=false;
    cancelAnimationFrame(frame);
    observer.disconnect();
    clearTimeout(tapTimer);
  }
  // launch: where a Vex thrown from another page enters, in viewport pixels per frame.
  function start(launch) {
    resize();
    if (!W) return;
    if (launch) {
      root.classList.add('touched');
      place(clamp(launch.x,R*1.3,W-R*1.3),clamp(launch.y,R*1.3,floorY()),clamp(launch.vx,-45,45),clamp(launch.vy,-45,45));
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
  return {root,start,destroy};
}
