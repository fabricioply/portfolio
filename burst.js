// Paint stays behind the page. Only the flying drops pass over the content.
function scatter(parent, sprite, reduced, done) {
  const w=innerWidth, h=innerHeight;
  function layer(z) {
    const canvas=document.createElement('canvas');
    canvas.width=w;
    canvas.height=h;
    canvas.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:'+z;
    canvas.setAttribute('aria-hidden','true');
    parent.append(canvas);
    return canvas.getContext('2d');
  }
  const dark=parent.querySelector('.sheet #contato, .sheet #arcade');
  const paper=layer(-1), air=layer(8);
  // On dark panels, reuse the ink silhouette as a faint highlight.
  const highlight=dark?layer(6):null;
  if(highlight) highlight.canvas.style.filter='invert(1)';
  function center() {
    const b=sprite.getBoundingClientRect();
    return [b.left+b.width/2,b.top+b.height*(sprite.matches('.wanderer') ? .585 : .55)];
  }
  const [x,y]=center();
  const drops=[];
  const size=Math.min(w,h);
  const random=Math.random;
  for(let i=0;i<22;i++){
    const px=random()*w, py=random()*h;
    const radius=size*(.032+random()**2*.115);
    const lag=random()*360;
    const stain=new Path2D();
    const points=[];
    for(let k=0;k<56;k++){
      const a=k*Math.PI/28;
      const r=.75+random()*.32+(k%5===0?random()**2*.94:0);
      points.push([Math.cos(a)*r,Math.sin(a)*r]);
    }
    for(let k=0;k<points.length;k++){
      const [x,y]=points[k], [nx,ny]=points[(k+1)%points.length];
      const mx=(x+nx)/2, my=(y+ny)/2;
      if(!k) stain.moveTo(mx,my);
      else stain.quadraticCurveTo(x,y,mx,my);
    }
    stain.closePath();
    for(let j=0;j<15;j++){
      const a=j*2.4, spread=j===0?0:radius*(.6+random()**3*1.6);
      drops.push({
        x:px+Math.cos(a)*spread,y:py+Math.sin(a)*spread,
        r:j===0?radius:radius*(.035+random()**4*.47),
        stain:j===0?stain:null,lag:lag+random()*140, bend:(random()-.5)*size*.32,
        flight:330+random()*340,angle:a
      });
    }
  }
  function ellipse(ctx,x,y,r,s,a) {
    ctx.beginPath();
    ctx.ellipse(x,y,r,s,a,0,Math.PI*2);
    ctx.fill();
  }
  const start=performance.now();
  let frame;
  function cleanup(completed=false){
    cancelAnimationFrame(frame);
    paper.canvas.remove();
    air.canvas.remove();
    highlight?.canvas.remove();
    sprite.style.visibility='';
    done(completed);
  }
  const clamp=v=>Math.max(0,Math.min(1,v));
  function paint(now){
    const t=Math.max(0,now-start);
    if(t>3450 || (reduced.matches && t>1350)) return cleanup(true);
    const [cx,cy]=center();
    paper.clearRect(0,0,w,h);
    air.clearRect(0,0,w,h);
    paper.fillStyle=air.fillStyle='#111';
    const returning=t>1800;
    const gather=clamp((t-2760)/600);
    const opacity=reduced.matches ? .19*(1-clamp((t-950)/400)) : .21;
    paper.canvas.style.opacity=opacity;
    for(const d of drops){
      const u=reduced.matches?1:returning?1-clamp((t-1800-d.lag)/940):clamp((t-d.lag*.14)/d.flight);
      if(u<=0) continue;
      const f=1-(1-u)**2;
      const wet=clamp((u-.67)/.33);
      if(wet && d.stain){
        paper.save();
        paper.translate(d.x,d.y);
        paper.rotate(d.lag);
        paper.scale(d.r*wet*1.15,d.r*wet);
        paper.fill(d.stain);
        paper.restore();
      }else if(wet) ellipse(paper,d.x,d.y,d.r*wet*1.45,d.r*wet,d.angle);
      if(u>=1) continue;
      const ox=returning?cx:x, oy=returning?cy:y;
      const dx=d.x-ox, dy=d.y-oy;
      const arc=Math.sin(f*Math.PI);
      const r=Math.min(d.r,13)*(1-wet)*(.6+.4*f);
      ellipse(air,ox+dx*f+d.bend*arc,oy+dy*f-arc*size*.16,r*(2.2-f),r,Math.atan2(dy,dx));
    }
    if(highlight){
      const rect=dark.getBoundingClientRect();
      highlight.clearRect(0,0,w,h);
      highlight.save();
      highlight.beginPath();
      highlight.roundRect(rect.left,rect.top,rect.width,rect.height,18);
      highlight.clip();
      highlight.globalAlpha=opacity*.55;
      highlight.drawImage(paper.canvas,0,0);
      highlight.restore();
    }
    if(!reduced.matches){
      const mass=returning?gather:1-clamp(t/230);
      const radius=sprite.getBoundingClientRect().width*.29*mass;
      ellipse(air,cx,cy,radius,radius*.8,0);
      air.canvas.style.opacity=1-clamp((t-3210)/230);
      if(t>3210) sprite.style.visibility='';
    }
    frame=requestAnimationFrame(paint);
  }
  sprite.style.visibility='hidden';
  frame=requestAnimationFrame(paint);
  return cleanup;
}

export function pingoTaps(viewer,head,reduced,onSingle){
  const hit=viewer.querySelector('.pet-hit');
  const walker=viewer.querySelector('.wanderer');
  let count=0,timer,burst,press;
  function reset(){
    clearTimeout(timer);
    count=0;
    press?.cancel();
    burst?.();
    burst=null;
  }
  function tap(event){
    if(burst) return;
    const gallery=event.currentTarget===head;
    const sprite=gallery?head.querySelector('canvas'):walker;
    clearTimeout(timer);
    press?.cancel();
    count++;
    if(!reduced.matches){
      const swell=1+count*.065;
      press=sprite.animate([{scale:'1.18 .78'},{scale:'.89 1.2'},{scale:String(swell)}],
        {duration:225,easing:'ease-out',fill:'forwards'});
    }
    if(count===5){
      burst=scatter(gallery?document.querySelector('#gallery'):viewer,sprite,reduced,completed=>{
        burst=null;
        count=0;
        press?.cancel();
        if(completed && !reduced.matches) sprite.animate([{scale:'.55 1.28'},{scale:'1.24 .82'},{scale:'.94 1.06'},{scale:'1'}],{duration:420});
      });
      return;
    }
    timer=setTimeout(()=>{
      const single=count===1;
      reset();
      if(single && gallery) onSingle();
    },550);
  }
  head.addEventListener('click',tap);
  hit.addEventListener('click',tap);
  window.addEventListener('hashchange',reset);
  window.addEventListener('resize',reset);
  reduced.addEventListener('change',reset);
  return {busy:()=>count>0,reset};
}
