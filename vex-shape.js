const black = '#111';

// The base stays planted while adjacent points exchange volume along the contour.
export function traceBody(ctx,t,lean,belly=0) {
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
}

export function liquidBody(ctx,t,lean,belly) {
  traceBody(ctx,t,lean,belly);
  ctx.fillStyle = black;
  ctx.fill();
}

export function dot(ctx,x,y,rx,ry,fill=black,rotation=0) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x,y,rx,ry,rotation,0,Math.PI*2);
  ctx.fill();
}

export function drawPupilEye(ctx,x,y,dx,dy,lid,size=1) {
  dot(ctx,x,y,25*size,36*lid*size,'#fff',.04);
  dot(ctx,x+dx,y+dy*lid,12,19*lid);
  dot(ctx,x+dx+4,y+(dy-7)*lid,2.8,3.4*lid,'white');
}
