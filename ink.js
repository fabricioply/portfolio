import { vexTaps } from './burst.js';
import { askMotion } from './vexlab.js';

const black = '#111';
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const tau = Math.PI*2;

// The base stays planted while adjacent points exchange volume along the contour.
function liquidBody(ctx,t,lean,belly=0) {
  const wave = Math.sin(2.9*t);
  const crest = Math.sin(1.8*t+1);
  const drift = 9*Math.cos(t*2.3);
  const tip = 15*wave+lean*32;
  // belly: 0 sits flat on a surface, 1 is airborne and rounds into a drop.
  const sag = belly*46;
  ctx.beginPath();
  ctx.moveTo(-101+belly*12,6-belly*10);
  ctx.bezierCurveTo(-120+belly*14, -9, -80+drift, -16, -87+drift, -45);
  ctx.bezierCurveTo(-97+drift,-76,-65,-58,-63+wave*8,-88);
  ctx.bezierCurveTo(-59,-120+drift,-30+tip,-88,-17+tip,-112+crest*8);
  ctx.bezierCurveTo(5+tip,-146+crest*8,14+tip,-96,42+drift,-104);
  ctx.bezierCurveTo(85+wave*9,-114,60+drift,-70,80+drift,-53);
  ctx.bezierCurveTo(98+drift,-35,79,-23,103+wave*7-belly*10,-8);
  ctx.bezierCurveTo(128-belly*22,14+sag*.6,69,6+sag,45,8+sag);
  ctx.bezierCurveTo(3,13+wave*4+sag*1.08,-76+belly*8,12+sag*.9,-101+belly*12,6-belly*10);
  ctx.fillStyle = black;
  ctx.fill();
}

function dot(ctx,x,y,rx,ry,fill=black,rotation=0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x,y,rx,ry,rotation,0,Math.PI*2);
  ctx.fill();
}

// Both poses share the same silhouette, with the origin at the contact point.
function vex(ctx,t,x,y,stretch,lean,curiosity=0,belly=0) {
  ctx.save();
  // A rounded belly is lifted so its lowest point stays on the contact point.
  ctx.translate(0,-belly*44);
  ctx.transform(1-stretch,-.01,-lean,1+stretch,0,0);
  liquidBody(ctx,t,lean,belly);
  const wave = Math.sin(t*3);
  dot(ctx,-84+wave*7,-96+wave*12,7-wave*2,10+wave*3,black,-.64);
  dot(ctx,72-wave*9,-112-wave*11,6+wave*2,9-wave*3,black,.5);
  ctx.translate(3*wave,-53);
  ctx.rotate(.035*wave+curiosity*.16);
  ctx.translate(0,53);
  const blink = Math.max(.05,Math.min(1,Math.abs(t%4.1-3.65)*12));
  eyes(ctx,x,y,blink,curiosity);
  ctx.restore();
}

function eyes(ctx,x,y,blink,curiosity) {
  for (const side of [-1,1]) {
    const eyeX = side*29+x*.65;
    const eyeY = -53+y*.6;
    const interest = 1+curiosity*side*.13;
    dot(ctx,eyeX,eyeY,25*interest,36*blink*interest,'#fff',.04);
    dot(ctx,eyeX+x*.85,eyeY+y*.9*blink,12,19*blink);
    dot(ctx,eyeX+x*.85+4,eyeY+(y*.9-7)*blink,2.8,3.4*blink,'white');
  }
}

export function ink(stage, reduced, onSingle, onFling) {
  const viewer = document.querySelector('#viewer');
  const head = stage.querySelector('.sprite');
  const taps=vexTaps(viewer,head,reduced,onSingle);
  const face = head.querySelector('canvas').getContext('2d');
  const ctx = stage.querySelector('.splash').getContext('2d');
  let x = -5, y = 4, tx = -5, ty = 4;
  let direction = 1, start = -5000, accent = '#df8718';
  let frame;
  let perchX=0, perchSpeed=0, step=0, intent=0, nextLook=performance.now()+3000, belly=0;
  const specks = Array.from({length:74}, (_,i) => ({
    a: i*2.39996,
    distance: .95+.18*Math.sin(i*48.72),
    size: 1.8+Math.sin(i*7.1)**6*7,
    colored: i%5===0
  }));
  document.addEventListener('pointermove',event=>{
    if (viewer.open || reduced.matches) return;
    const box = head.getBoundingClientRect();
    const railing = head.parentElement.getBoundingClientRect();
    const side = (event.clientX-railing.left)/railing.width-.5;
    if (event.clientY>railing.top-40 && event.clientY<railing.bottom) {
      intent=clamp(side*.55,-.21,.21);
      nextLook=performance.now()+2400;
    }
    const dx = event.clientX-box.left-box.width/2;
    const dy = event.clientY-box.top-box.height*.646;
    const length = Math.max(75,Math.hypot(dx,dy));
    tx = dx/length*12;
    ty = dy/length*14;
  });
  function paint(now) {
    if (viewer.open) return;
    const t = now*.001;
    const age = Math.max(0,(now-start)*.001);
    const jump = Math.sin(Math.PI*Math.min(1,age/.72));
    const impact = Math.sin(age*18)*Math.exp(-age*4.5);
    x += (tx-x)*.12;
    y += (ty-y)*.12;
    if (!reduced.matches && now>nextLook) {
      intent=(Math.random()-.5)*.36;
      nextLook=now+2800+Math.random()*2500;
      tx=Math.sign(intent)*9;
      ty=8;
    }
    if (reduced.matches) {
      perchX=perchSpeed=intent=0;
    }
    perchSpeed=taps.busy()?0:(perchSpeed+(intent-perchX)*.024)*.8;
    perchX+=perchSpeed;
    step+=Math.abs(perchSpeed)*30;
    head.style.marginLeft=(100*perchX)+'%';
    const pace=Math.min(1,Math.abs(perchSpeed)*75);
    const footfall=Math.sin(step)*pace;
    // Switching projects is a small leap: crouch, arc, splat, wobble.
    const ms=reduced.matches?1e4:(now-start);
    const crouch=ms<120?Math.sin(ms/120*Math.PI/2)**2:0;
    const u=clamp((ms-120)/380,0,1);
    const airborne=ms>=120 && u<1;
    const lift=airborne?4*30*u*(1-u):0;
    const rush=airborne?(1-2*u):0;
    const rest=Math.max(0,(ms-500)/1000);
    const landing=ms>=500?Math.sin(rest*19)*Math.exp(-rest*5.5):0;
    belly+=((airborne?1:0)-belly)*.45;
    face.setTransform(2,0,0,2,280,446);
    face.clearRect(-140,-223,280,260);
    face.save();
    face.translate(0,-lift);
    // Head first on the way up, belly first on the way down.
    face.translate(0,-55);
    face.rotate(direction*.32*rush);
    face.translate(0,55);
    vex(face,t,x,y,.36*rush*rush+.06*belly-.26*crouch-.34*landing+.06*Math.abs(footfall),
      -direction*crouch*.12+clamp(perchSpeed*10,-.14,.14),Math.sin(t*1.2)*.4,belly);
    for (const side of [-1,1]) {
      const tuck=1-.6*belly;
      const hand=side*(76+10*crouch+18*Math.max(0,landing))*(1-.35*belly)+side*footfall*16;
      const raise=Math.max(0,side*footfall*10)-14*belly;
      dot(face,hand,2-raise,24*tuck,17*tuck,black,side*.24);
      dot(face,hand+side*15*tuck,7-raise,8*tuck,13*tuck,black,side*.21);
    }
    face.restore();
    // Fixed coordinates on a canvas sized by the reel, independent of the viewport.
    ctx.setTransform(1,0,0,1,720,515);
    ctx.clearRect(-720,-515,1440,980);
    ctx.beginPath();
    for (let i=0;i<=240;i++) {
      const a = i*Math.PI/120;
      const ripple = .07*Math.sin(7*a+t)+.05*Math.cos(13*a-t*1.2)+.04*Math.sin(20*a+t);
      const r = 1.02+ripple+impact*.08;
      const px = r*570*Math.cos(a);
      const py = r*375*Math.sin(a);
      // Give the moving crown room to separate from the larger pool.
      const offset = (px-perchX*810)/236;
      const channel = Math.exp(-offset*offset*offset*offset);
      ctx.lineTo(px,py+Math.max(0,-py-240)*channel);
    }
    ctx.fillStyle = black;
    ctx.fill();
    for (const drop of specks) {
      const a = drop.a;
      const r = drop.distance+.024*Math.sin(t+a*9)+jump*.22;
      const px = 560*r*Math.cos(a);
      const py = 390*r*Math.sin(a);
      if (Math.abs(px-perchX*810)<140 && py<0) continue;
      dot(ctx,px,py,drop.size*1.5,drop.size,drop.colored?accent:black,a);
    }
    if (!reduced.matches) frame = requestAnimationFrame(paint);
  }
  function resume() {
    cancelAnimationFrame(frame);
    paint(reduced.matches ? 0 : performance.now());
  }
  viewer.addEventListener('close',resume);
  reduced.addEventListener('change',resume);
  resume();
  const walker = companion(viewer,reduced,taps);
  const changeScreen = inkTransition(viewer,head,walker,reduced);
  // Either Vex can be grabbed and thrown; a real throw opens his own page.
  flingable(head,head.querySelector('canvas'),()=>{
    const box=head.querySelector('canvas').getBoundingClientRect();
    return {x:box.left+box.width/2,y:box.top+box.height*.646};
  },onFling,taps);
  flingable(viewer.querySelector('.pet-hit'),viewer.querySelector('.wanderer'),()=>({
    x:walker.state.x,y:walker.state.y-walker.state.width*.2
  }),onFling,taps);
  return {
    changeScreen,
    arrive: walker.arrive,
    throwInk(sign,color) {
      direction=sign;
      intent=-sign*.1;
      nextLook=performance.now()+2200;
      accent = color;
      if (!reduced.matches) start = performance.now();
      else resume();
    }
  };
}

// Dragging moves the drawing with the hand, stretched along the motion; letting go after
// a real pull hands the Vex, still moving, to his own page.
function flingable(handle,sprite,centre,onFling,taps) {
  let press=null, justThrown=false;
  handle.addEventListener('pointerdown',event=>{
    if (!event.isPrimary) return;
    press={id:event.pointerId,x:event.clientX,y:event.clientY,from:centre(),moving:false,
      trail:[{x:event.clientX,y:event.clientY,t:performance.now()}]};
  });
  window.addEventListener('pointermove',event=>{
    if (!press || event.pointerId!==press.id) return;
    const dx=event.clientX-press.x, dy=event.clientY-press.y;
    if (!press.moving && Math.hypot(dx,dy)>12) {
      press.moving=true;
      taps.reset();
      try { handle.setPointerCapture(press.id); } catch {}
    }
    if (!press.moving) return;
    const now=performance.now();
    press.trail.push({x:event.clientX,y:event.clientY,t:now});
    while (press.trail.length>2 && now-press.trail[0].t>90) press.trail.shift();
    const a=press.trail[0], b=press.trail.at(-1), ms=Math.max(8,b.t-a.t);
    const vx=(b.x-a.x)/ms, vy=(b.y-a.y)/ms, speed=Math.hypot(vx,vy);
    const angle=Math.atan2(vy,vx), stretch=Math.min(.35,speed*.12);
    sprite.style.transform=`translate(${dx}px,${dy}px) rotate(${angle}rad) scale(${1+stretch},${1-stretch*.5}) rotate(${-angle}rad)`;
  });
  function release(event) {
    if (!press || event.pointerId!==press.id) return;
    const was=press;
    press=null;
    sprite.style.transform='';
    if (!was.moving) return;
    // The throw is a tap, the one moment iOS lets the page ask for the motion sensors.
    askMotion();
    justThrown=true;
    setTimeout(()=>justThrown=false,0);
    const dx=event.clientX-was.x, dy=event.clientY-was.y;
    if (Math.hypot(dx,dy)<40) return;
    const a=was.trail[0], b=was.trail.at(-1), ms=Math.max(8,b.t-a.t);
    onFling?.({x:was.from.x+dx,y:was.from.y+dy,vx:(b.x-a.x)/ms*16.67,vy:(b.y-a.y)/ms*16.67});
  }
  window.addEventListener('pointerup',release);
  window.addEventListener('pointercancel',release);
  // A drag is not a tap: keep it from rolling a project or counting toward the burst.
  handle.addEventListener('click',event=>{
    if (!justThrown) return;
    event.stopImmediatePropagation();
    event.preventDefault();
  },true);
}

// Stops are anchored to the page, not to fixed percentages of the scroll range.
function explore(sheet) {
  const stops = [];
  const compact = innerWidth <= 740;
  const size = compact ? 71 : 112;
  function add(selector, placement) {
    sheet.querySelectorAll(selector).forEach((node,i) => {
      const box = node.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const [x,y,dir,width=size] = placement(box,i);
      stops.push({node,x:clamp(x,width*.4,innerWidth-width*.4),y,dir,width});
    });
  }
  add('.portrait',b=>[b.left+b.width*.13,b.bottom-5,1,size*1.4]);
  add('.bio-links',b=>[b.right-60,b.bottom+size*.54,-1]);
  add('.career li',b=>[b.left+5,b.top+31,1,compact?66:94]);
  add('.tools dt',b=>[b.left-(compact?26:36),b.top+28,1,compact?62:88]);
  add('.catalog a',(b,i)=>[b.left+b.width*(i%2?.72:.28),b.top+2,i%2?-1:1]);
  add('.preview',b=>{
    const preview=sheet.querySelector('.preview');
    const travel=preview.scrollWidth-preview.clientWidth;
    const fraction=travel>1 ? preview.scrollLeft/travel : .05;
    return [b.left+b.width*(.22+.56*fraction),b.top+2,fraction>.5?-1:1];
  });
  add('.preview',b=>[b.right-size*.53,b.bottom+size*.49,-1]);
  add('.proj-row',b=>[b.left+7,b.top+62,1,compact?62:90]);
  add('.contact-card',b=>[b.right-size*.58,b.top+1,-1,compact?64:90]);
  return stops;
}

// Time, advance toward the portrait, ink radius, axial stretch, eyelid opening.
// The longer wind-up before the last leap gives the final hit its weight.
const poses = [
  [0,    0, 0, 1, 1],
  [210,-.22,0, .69,.6],
  [345, .24,.04,1.55,1],
  [445, .52,.28,.68,.08],
  [545, .49,.252,.97,1],
  [740,-.04,0,1.2,1],
  [865,-.27,0,.73,.6],
  [990, .28,.06,1.56,1],
  [1090,.7,.396,.77,.08],
  [1220,.66,.36,1,1],
  [1440,0,0,1.29,1],
  [1590,-.24,0,.84,1],
  [1820,-.34,0,.61,.38],
  [1910,-.33,0,.63,.38],
  [2040,.38,.07,1.76,1],
  [2150,1,.617,.94,.07],
  [2260,1,.593,1.02,1],
  [2390,1,.585,1,1],
  [2530,1,.59,1,.95],
  [2720,.89,.485,1.06,1],
  [3040,.19,.127,1.39,1],
  [3160,-.09,0,.74,.4],
  [3290,.025,0,1.09,1],
  [3410,0,0,1,1]
];

function portraitSplash(ctx,button,home,start,reveal) {
  const canvas=ctx.canvas;
  const side=Math.ceil(button.offsetWidth*1.8);
  canvas.width=canvas.height=Math.ceil(side*Math.min(2,devicePixelRatio));
  canvas.style.width=side+'px';
  const scale=canvas.width/side;
  return now=>{
    const ms=Math.max(0,now-start);
    if (ms>=poses.at(-1)[0] || !button.isConnected) return false;
    const i=poses.findIndex(p=>p[0]>ms);
    const a=poses[i-1], b=poses[i];
    const u=(ms-a[0])/(b[0]-a[0]);
    // Carry momentum through intermediate poses, braking only at reversals.
    const [,advance,radius,stretch,blink]=a.map((v,j)=>{
      const delta=b[j]-v;
      const prior=v-(poses[i-2]?.[j]??v);
      const after=(poses[i+1]?.[j]??b[j])-b[j];
      const enter=prior*delta>0 ? 2*prior*delta/(prior+delta) : 0;
      const exit=after*delta>0 ? 2*after*delta/(after+delta) : 0;
      return v+delta*u*u*(3-2*u)+u*(1-u)*((1-u)*enter-u*exit);
    });
    const rect=button.getBoundingClientRect();
    const d=button.offsetWidth;
    const dx=rect.left+rect.width/2-home.x, dy=rect.top+rect.height/2-home.y;
    const angle=Math.atan2(dy,dx);
    const x=home.x+dx*advance, y=home.y+dy*Math.max(-.1,advance);
    canvas.style.translate=(x-side/2)+'px '+(y-side/2)+'px';
    ctx.setTransform(scale,0,0,scale,canvas.width/2,canvas.height/2);
    ctx.clearRect(-side/2,-side/2,side,side);
    const time=now/1000;
    const morph=clamp(radius/.07,0,1);
    const unit=home.width*.0033;
    const r=Math.max(unit*74,radius*d);
    ctx.save();
    ctx.rotate(angle);
    // Trailing flecks pull away along the direction of launch.
    if (stretch>1.15 && b[1]>a[1]) {
      for (let j=-1;j<=1;j++) {
        const length=(stretch-1.15)*d*(j?.16:.24);
        dot(ctx,-r*stretch-length*1.35,j*r*.48,length,1.6);
      }
    }
    ctx.scale(stretch,1/Math.sqrt(stretch));
    ctx.rotate(-angle);
    if (morph<1) {
      ctx.save();
      const k=unit*(1-morph*.45);
      ctx.scale(k,k);
      ctx.translate(0,53);
      liquidBody(ctx,time,.1);
      for (const sign of [-1,1]) dot(ctx,sign*52,6,29,14);
      ctx.restore();
    }
    if (morph>0) {
      ctx.beginPath();
      for (let n=0;n<128;n++) {
        const t=tau*n/128;
        const edge=r*Math.min(1,morph*2)*(1+.035*Math.sin(5*t+time*9)+.022*Math.cos(9*t-time*13));
        ctx.lineTo(edge*Math.cos(t),edge*Math.sin(t));
      }
      ctx.closePath();
      ctx.fillStyle=black;
      ctx.fill();
    }
    ctx.restore();
    for (const hit of [445,1090,2150]) {
      const age=(ms-hit)/320;
      if (age<0 || age>=1) continue;
      const reach=hit===445?.3:hit===1090?.42:.61;
      for (let j=0;j<11;j++) {
        const t=j*tau/11+hit;
        const dist=d*(reach+age*(.15+.09*Math.sin(j*7)));
        const drop=d*(1-age)*(.016+.011*Math.cos(j*4));
        dot(ctx,home.x+dx*reach/.61-x+dist*Math.cos(t),
          home.y+dy*reach/.61-y+dist*Math.sin(t)+age*age*d*.12,drop*1.65,drop,black,t);
      }
    }
    ctx.save();
    const face=Math.max(unit,r*.007);
    ctx.translate(0,-r*.14*morph);
    ctx.scale(face,face);
    ctx.translate(0,53);
    const aim=ms<2150?1:ms<2530?0:-1;
    eyes(ctx,aim*9,-aim*8,blink,0);
    ctx.restore();
    if (ms>=2220) reveal();
    return true;
  };
}

function companion(viewer,reduced,taps) {
  const sheet = viewer.querySelector('.sheet');
  const canvas = viewer.querySelector('.wanderer');
  const ctx = canvas.getContext('2d');
  const state = {x:0,y:0,width:96};
  let frame, last=0, stop, target, lastScroll=0, landed=0;
  let vx=0, vy=0, stride=0, pointer, gazeX=0, gazeY=0;
  // A leap between landmarks: wind-up, ballistic arc, then an impact sized by the fall.
  let hop=null, spin=0, impact=0, belly=0;
  const splats=[];
  let inspectUntil=0, attention, moving=false, nextPeek=0;
  const tracks = [];
  const portrait=document.querySelector('.portrait');
  const hit=viewer.querySelector('.pet-hit');
  let hintAt=0;
  function hint(now) {
    if (reduced.matches || stop!==portrait || moving || taps.busy()) return 0;
    const elapsed=now-hintAt;
    if (elapsed<0) return 0;
    if (elapsed>1650) {
      hintAt=now+5600+Math.random()*4300;
      return 0;
    }
    const photo=portrait.getBoundingClientRect();
    const angle=Math.atan2(photo.top+photo.height/2-state.y+state.width*.175,
      photo.left+photo.width/2-state.x);
    gazeX+=.32*(13*Math.cos(angle)-gazeX);
    gazeY+=.32*(13*Math.sin(angle)-gazeY);
    // A short crouch, a high hop and a smaller echo.
    const hop=(delay,duration)=>{
      const phase=(elapsed-delay)/duration;
      if (phase<-.3 || phase>1) return 0;
      if (phase<0) return .16*Math.sin(phase*Math.PI/.3);
      return 4*phase*(1-phase);
    };
    return hop(540,355)+.64*hop(1000,290);
  }
  let splash, nextColor;
  function revealPortrait() {
    if (nextColor===undefined) return;
    portrait.setAttribute('aria-pressed',String(nextColor));
    nextColor=undefined;
  }
  function finishSplash() {
    if (!splash) return;
    splash=null;
    hit.hidden=false;
    hintAt=performance.now()+8000;
    canvas.width=400;
    canvas.height=360;
    revealPortrait();
  }
  portrait.addEventListener('click',()=>{
    if (splash) return;
    taps.reset();
    nextColor=portrait.getAttribute('aria-pressed')!=='true';
    if (reduced.matches) {
      revealPortrait();
      return;
    }
    attention=portrait;
    const now=performance.now();
    inspectUntil=now+4800;
    nextPeek=now+6000;
    choose(true);
    tracks.length=0;
    hit.hidden=true;
    splash=portraitSplash(ctx,portrait,{x:state.x,y:state.y-state.width*.175,width:state.width},now,revealPortrait);
    if (!frame) frame=requestAnimationFrame(draw);
  });

  function choose(reset=false) {
    if (!viewer.open) return;
    const stops = explore(sheet);
    const floor = viewer.clientHeight-12;
    const limit = viewer.scrollHeight-viewer.clientHeight;
    const top = viewer.scrollTop < 8;
    const bottom = limit>8 && viewer.scrollTop>=limit-6;
    const focus = viewer.clientHeight * (top ? .34 : bottom ? .74 : .53);
    const now = performance.now();
    const score = candidate => {
      const visible = candidate.y>80+candidate.width*.48 && candidate.y<floor;
      const interested = candidate.node===attention && now<inspectUntil && visible;
      const staying = candidate.node===stop;
      return Math.abs(candidate.y-focus)+(visible?0:2000)-(interested?1200:0)-(staying?36:0);
    };
    stops.sort((a,b)=>score(a)-score(b));
    const next = stops[0];
    if (!next) return;
    if (next.node!==stop || reset) {
      landed=now;
      hintAt=now+1450;
    }
    stop=next.node;
    target={...next,y:clamp(next.y,87+next.width*.47,floor)};
    if (reset || reduced.matches) {
      hop=null;
      Object.assign(state,target);
      vx=vy=0;
      nextPeek=now+2900;
    }
  }

  function draw(now) {
    frame=null;
    if (!viewer.open || !target) return;
    if (splash) {
      if (splash(now)) {
        frame=requestAnimationFrame(draw);
        return;
      }
      finishSplash();
      landed=now-800;
    }
    if (taps.busy() && !reduced.matches) {
      frame=requestAnimationFrame(draw);
      return;
    }
    const dt=clamp((now-last)/16.67,.1,2.5);
    last=now;
    if (!reduced.matches && now>nextPeek) {
      nextPeek=now+3200+Math.random()*1700;
      const peers=explore(sheet).filter(item=>item.node!==stop && item.y>150 &&
        item.y<viewer.clientHeight-15 && Math.abs(item.y-target.y)<100);
      if (peers.length) {
        attention=peers[Math.floor(Math.random()*peers.length)].node;
        inspectUntil=now+2200;
        choose();
      }
    }
    const dx=target.x-state.x, dy=target.y-state.y;
    const distance=Math.hypot(dx,dy);
    const wasMoving=moving;
    // Short shuffles stay on the ground; anything across a gap is a leap.
    if (!hop && !reduced.matches && (Math.abs(dy)>26 || distance>190)) {
      const rise=Math.max(0,-dy);
      hop={start:now,x0:state.x,y0:state.y,ex:target.x,ey:target.y,
        wind:130+Math.min(70,rise*.25),
        air:clamp(250+Math.sqrt(distance)*15,330,620),
        height:34+Math.abs(dx)*.16+rise*.35,dir:Math.sign(dx)||target.dir};
      vx=vy=0;
    }
    let crouch=0, flight=0, axis=0;
    if (hop) {
      hop.ex+=(target.x-hop.ex)*Math.min(1,.25*dt);
      hop.ey+=(target.y-hop.ey)*Math.min(1,.25*dt);
      const e=now-hop.start;
      if (e<hop.wind) {
        // Anticipation: sink, widen and lean away before pushing off.
        const p=e/hop.wind;
        crouch=Math.sin(p*Math.PI*.5)**2;
        vx=vy=0;
      } else if (e<hop.wind+hop.air) {
        const u=(e-hop.wind)/hop.air;
        const px=state.x, py=state.y;
        // Constant gravity: linear in time horizontally, parabolic vertically.
        state.x=hop.x0+(hop.ex-hop.x0)*u;
        state.y=hop.y0+(hop.ey-hop.y0)*u-4*hop.height*u*(1-u);
        vx=(state.x-px)/dt;
        vy=(state.y-py)/dt;
        const ux=hop.ex-hop.x0, uy=hop.ey-hop.y0-4*hop.height*(1-2*u);
        const fast=Math.min(1,Math.hypot(ux,uy)/Math.max(60,Math.hypot(ux,hop.ey-hop.y0)+4*hop.height));
        flight=Math.max(.12,fast*fast);
        // The leading end points along the path: head first going up, belly first coming down.
        axis=uy<0 ? Math.atan2(ux,-uy) : Math.atan2(-ux,uy);
        axis=clamp(axis,-.55,.55)*clamp(Math.abs(uy)/(Math.abs(ux)*.35+1),0,1);
      } else {
        impact=clamp(.35+Math.max(0,vy)/14+Math.abs(vx)/30,.35,1);
        state.x=hop.ex;
        state.y=hop.ey;
        hop=null;
        vx=vy=0;
        landed=now;
        if (!reduced.matches) for (let i=0;i<7;i++) {
          const side=i%2?1:-1;
          splats.push({x:side*(30+i*5),y:2,vx:side*(1.6+i*.55)*impact,vy:-(2.2+((i*7)%5)*.5)*impact,life:1});
        }
      }
    } else {
      // Lateral steps and vertical bounds use different spring rates.
      vx=(vx+dx*.032*dt)*Math.pow(.76,dt);
      vy=(vy+dy*.052*dt)*Math.pow(.69,dt);
      state.x+=vx*dt;
      state.y+=vy*dt;
    }
    moving=!!hop || distance>4 || Math.hypot(vx,vy)>1;
    if (wasMoving && !moving && now-landed>500) {
      landed=now;
      impact=0;
    }
    spin+=(axis-spin)*Math.min(1,.38*dt);
    state.width+=(target.width-state.width)*Math.min(.15*dt,1);
    const speed=hop?0:Math.min(1,Math.hypot(vx,vy)/9);
    const t=reduced.matches?0:now/1000;
    const rest=reduced.matches?10:Math.max(0,(now-landed)/1000);
    const sniff=hop?0:Math.sin(Math.PI*clamp((rest-.45)/1.3,0,1));
    const searching = reduced.matches || hop ? 0 : Math.sin(t*1.8)*.32;
    const lean=target.dir*sniff+searching;
    const lookAtPointer=!hop && pointer && now-pointer.time<1350;
    let gx=target.dir*(9+2*Math.sin(t*3)), gy=4*Math.cos(t*2.1)-3;
    if (sniff>.1) {
      gx=target.dir*11;
      gy=9*Math.sin(rest*4);
    }
    if (lookAtPointer || moving) {
      const ax=lookAtPointer?pointer.x-state.x:hop?hop.ex-state.x:dx;
      const ay=lookAtPointer?pointer.y-state.y:hop?hop.ey-state.y:dy;
      const len=Math.max(15,Math.hypot(ax,ay));
      gx=ax/len*12;
      gy=ay/len*12;
    }
    // Damped impact: a deep splat, a rebound past rest and two smaller wobbles.
    const landing=Math.sin(rest*19)*Math.exp(-rest*5.5)*(reduced.matches?0:1);
    // The eyes keep falling a beat after the body stops (follow-through).
    gy+=Math.max(0,landing)*impact*16;
    gazeX+=(gx-gazeX)*.2;
    gazeY+=(gy-gazeY)*.2;
    const jump=hop?0:hint(now);
    stride+=speed*dt*.34;
    const step=Math.sin(stride);
    const bounce=Math.abs(step)*speed;
    const stretch=jump*(jump<0?1:.16)+.04*Math.sin(t*3.2)*(1-flight)+bounce*.19-speed*.1
      -(.16+.26*impact)*landing+.07*sniff-.24*crouch+.42*flight-.04*belly;
    const tilt=hop?-hop.dir*crouch*.14:clamp(vx*.012,-.22,.22)+lean*.18;

    const size=state.width;
    const hitWidth=Math.max(44,size*.74), hitHeight=Math.max(44,size*.49);
    hit.style.width=hitWidth+'px';
    hit.style.height=hitHeight+'px';
    hit.style.transform='translate3d('+(state.x-hitWidth/2)+'px,'+(state.y-hitHeight+size*.055-Math.max(0,jump)*size*.145)+'px,0)';
    canvas.style.width=size+'px';
    canvas.style.translate=(state.x-size/2)+'px '+(state.y-size*.76)+'px';
    ctx.setTransform(1.32,0,0,1.32,200,304);
    ctx.clearRect(-152,-231,304,274);
    // Canvas units per CSS pixel, so trails stay where they were shed on the page.
    const unit=400/(1.32*size);
    const shadow=(90-30*bounce-38*jump+14*crouch)*(1-flight);
    if (shadow>4) dot(ctx,0,9,shadow,10,'#1113');
    if ((speed>.35 || flight>.45) && tracks.length<10) {
      tracks.push({x:-vx*unit*1.4,y:-vy*unit*1.4-(flight?50:0),life:flight?.75:1});
    }
    for (const drop of tracks) {
      drop.x-=vx*unit*dt;
      drop.y-=vy*unit*dt;
      drop.life*=Math.pow(.8,dt);
      dot(ctx,drop.x,drop.y,18*drop.life,11*drop.life);
    }
    while (tracks.length && tracks[0].life<.04) tracks.shift();
    for (const drop of splats) {
      drop.x+=drop.vx*dt;
      drop.y+=drop.vy*dt;
      drop.vy+=.42*dt;
      // Droplets that hit the ground flatten and soak in.
      if (drop.y>7) {
        drop.y=7;
        drop.vy=0;
        drop.vx*=.6;
        drop.life*=Math.pow(.86,dt);
      } else drop.life*=Math.pow(.97,dt);
      dot(ctx,drop.x,drop.y,9*drop.life,(drop.y>=7?4:7)*drop.life);
    }
    while (splats.length && splats.some(drop=>drop.life<.08)) splats.splice(splats.findIndex(drop=>drop.life<.08),1);
    ctx.translate(0,-bounce*30-Math.max(0,jump)*44);
    // In the air the body turns around its own middle, not around its feet.
    ctx.translate(0,-55);
    ctx.rotate(spin);
    ctx.translate(0,55);
    belly+=((hop && now-hop.start>=hop.wind ? 1 : 0)-belly)*Math.min(1,(hop?.45:.55)*dt);
    vex(ctx,t,gazeX,gazeY,stretch,tilt,lean,belly);
    const splay=Math.max(0,landing)*impact;
    for (const side of [-1,1]) {
      const paw=side*(52+12*crouch+16*splay-16*flight)+side*step*30*speed;
      dot(ctx,paw,6+side*step*13*speed-8*belly+20*belly,(29-6*flight)*(1-.55*belly),14*(1-.3*belly),black,side*(step*.55*speed+.5*flight));
    }
    if (!reduced.matches) frame=requestAnimationFrame(draw);
  }
  function arrive() {
    finishSplash();
    if (!viewer.open) return;
    attention=null;
    lastScroll=viewer.scrollTop;
    tracks.length=splats.length=0;
    hop=null;
    spin=impact=belly=0;
    choose(true);
    landed=performance.now();
    cancelAnimationFrame(frame);
    draw(landed);
  }
  function update() {
    if (!viewer.open) return;
    const delta=viewer.scrollTop-lastScroll;
    lastScroll=viewer.scrollTop;
    if (delta) {
      finishSplash();
      // Follow the page until the next landmark takes over.
      state.y=clamp(state.y-delta,105,viewer.clientHeight-4);
      if (hop) {
        hop.y0-=delta;
        hop.ey-=delta;
      }
      inspectUntil=0;
      nextPeek=performance.now()+2600;
    }
    choose();
    if (!frame) frame=requestAnimationFrame(draw);
  }
  viewer.addEventListener('close',finishSplash);
  window.addEventListener('resize',finishSplash);
  viewer.addEventListener('scroll',update,{passive:true});
  sheet.addEventListener('scroll',event=>{
    if (!event.target.matches('.preview')) return;
    attention=event.target;
    inspectUntil=performance.now()+1500;
    update();
  },{capture:true,passive:true});
  sheet.addEventListener('animationend',update);
  viewer.addEventListener('pointermove',event=>{
    if (reduced.matches) return;
    pointer={x:event.clientX,y:event.clientY,time:performance.now()};
  });
  function notice(event) {
    if (splash || reduced.matches) return;
    const item=event.target.closest('.catalog a,.career li,.contact-card,.tools dt,.portrait,.proj-row,.preview,.bio-links');
    if (!item || item.contains(event.relatedTarget)) return;
    attention=item;
    inspectUntil=performance.now()+1900;
    nextPeek=inspectUntil+900;
    choose();
  }
  viewer.addEventListener('pointerover',notice);
  viewer.addEventListener('focusin',notice);
  new ResizeObserver(update).observe(sheet);
  reduced.addEventListener('change',arrive);
  return {arrive,state};
}

// Move the same canvas across the dialog boundary while the screen is opaque.
function inkTransition(viewer,head,walker,reduced) {
  const cover=document.createElement('canvas');
  cover.className='ink-curtain';
  cover.setAttribute('aria-hidden','true');
  const ctx=cover.getContext('2d');
  let frame;
  // The ink always grows out of, and drains back into, the Vex on screen.
  // x,y is the middle of its body and bw the body's width, read from the live canvas.
  function origin() {
    // In the lab the playground's Vex stands in for the companion.
    const lab=viewer.open && viewer.querySelector('.vex-body');
    if (lab?.vexPoint) {
      const {x,y,bw}=lab.vexPoint();
      return {x,y,bw,r:bw*.42,sprite:lab};
    }
    const sprite=viewer.open?viewer.querySelector('.wanderer'):head.querySelector('canvas');
    const box=sprite.getBoundingClientRect();
    const bw=box.width*(viewer.open?.67:.73);
    return {x:box.left+box.width/2,y:box.top+box.height*(viewer.open?.643:.646),bw,r:bw*.42,sprite};
  }
  function mount() {
    (viewer.open?viewer:document.body).append(cover);
  }
  function paint(point,amount,now,pose) {
    const {x,y,r,sprite}=point;
    const w=innerWidth,h=innerHeight;
    if (cover.width!==w || cover.height!==h) {
      cover.width=w;
      cover.height=h;
    }
    const far=Math.hypot(Math.max(x,w-x),Math.max(y,h-y));
    const size=r+amount*far*1.47;
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle=black;
    ctx.beginPath();
    for (let i=0;i<=240;i++) {
      const a=i*tau/240;
      const wave=.13*Math.sin(a*5+now*.006)+.08*Math.cos(a*9-now*.005)+.05*Math.sin(a*17+now*.01);
      const reach=size*(1+wave);
      ctx.lineTo(x+reach*Math.cos(a),y+reach*Math.sin(a));
    }
    ctx.fill();
    for (let i=0;i<15;i++) {
      const a=i*2.4;
      const dist=size*(1.18+.15*Math.sin(i*6.7));
      dot(ctx,x+dist*Math.cos(a),y+dist*Math.sin(a),size*.065,size*.038,black,a);
    }
    // No eyes of its own: the real Vex sits on top, so there is only ever one.
    const box=sprite.getBoundingClientRect();
    if (!box.width) return;
    if (!pose) {
      ctx.drawImage(sprite,box.left,box.top,box.width,box.height);
      return;
    }
    // In transit the same Vex is carried across, scaled to its size at either end
    // and stretched along the direction it travels.
    const k=pose.bw/point.bw;
    ctx.save();
    ctx.translate(pose.x,pose.y);
    ctx.rotate(pose.angle);
    ctx.scale(1+pose.stretch,1-pose.stretch*.55);
    ctx.rotate(-pose.angle);
    ctx.drawImage(sprite,(box.left-x)*k,(box.top-y)*k,box.width*k,box.height*k);
    ctx.restore();
  }
  return render=>{
    cancelAnimationFrame(frame);
    if (reduced.matches) {
      cover.remove();
      render();
      walker.arrive();
      return;
    }
    const source=origin();
    let destination, travelStart, travel;
    const start=performance.now();
    const ease=u=>u<.5?4*u*u*u:1-(-2*u+2)**3/2;
    mount();
    function animate(now) {
      const elapsed=now-start;
      if (elapsed<410) {
        paint(source,clamp(elapsed/410,0,1)**2.1,now);
      } else if (!destination) {
        paint(source,1,now);
        render();
        mount();
        walker.arrive();
        destination=origin();
        travelStart=now;
        travel=clamp(260+Math.hypot(destination.x-source.x,destination.y-source.y)*.45,320,580);
      } else if (now-travelStart<travel) {
        // Under the full curtain the eyes glide to the new spot on a shallow arc.
        destination=origin();
        const u=(now-travelStart)/travel;
        const e=ease(u);
        const dx=destination.x-source.x, dy=destination.y-source.y;
        const lift=Math.min(120,Math.hypot(dx,dy)*.18);
        const speed=Math.sin(Math.PI*u);
        paint(destination,1,now,{
          x:source.x+dx*e,
          y:source.y+dy*e-lift*Math.sin(Math.PI*e),
          bw:source.bw+(destination.bw-source.bw)*e,
          angle:Math.atan2(dy-lift*Math.PI*Math.cos(Math.PI*e),dx),
          stretch:.26*speed*speed
        });
      } else if (now-travelStart<travel+510) {
        destination=origin();
        const progress=clamp((now-travelStart-travel)/510,0,1);
        paint(destination,(1-progress)**2.3,now);
      } else {
        cover.remove();
        return;
      }
      frame=requestAnimationFrame(animate);
    }
    frame=requestAnimationFrame(animate);
  };
}
