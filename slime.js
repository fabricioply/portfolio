// Wet slime sounds, made on the fly with Web Audio: no audio files.
// Everything is built from two ingredients: a burst of filtered noise (the slap and the
// spatter) and short sine "bubbles" whose pitch jumps up as they pop (the wet blop).
// Browsers only allow sound after the visitor touches the page, so `wake()` must be
// called from inside a tap or click before anything is heard.

let ctx=null, out=null, noise=null;
const last={};

function setup() {
  const Context=window.AudioContext||window.webkitAudioContext;
  if (!Context) return false;
  ctx=new Context();
  out=ctx.createDynamicsCompressor();
  out.threshold.value=-18;
  out.ratio.value=4;
  const master=ctx.createGain();
  master.gain.value=.55;
  out.connect(master).connect(ctx.destination);
  // One second of white noise, reused by every slap.
  noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
  const data=noise.getChannelData(0);
  for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
  return true;
}

export function wake() {
  if (!ctx && !setup()) return;
  if (ctx.state==='suspended') ctx.resume().catch(()=>{});
}

const ready=()=>ctx && ctx.state==='running';

// Keeps a burst of events (a shake, a spray of drops) from turning into a buzz.
function gap(name,ms) {
  const now=performance.now();
  if (now-(last[name]||0)<ms) return false;
  last[name]=now;
  return true;
}

function voice(pan=0) {
  const gain=ctx.createGain();
  if (ctx.createStereoPanner) {
    const panner=ctx.createStereoPanner();
    panner.pan.value=Math.max(-1,Math.min(1,pan));
    gain.connect(panner).connect(out);
  } else gain.connect(out);
  return gain;
}

// A bubble: a sine that leaps up in pitch while it dies away. Many of them, quick and
// slightly detuned, are what makes a sound read as wet.
function bubble(at,from,to,length,level,pan) {
  const osc=ctx.createOscillator(), gain=voice(pan);
  osc.type='sine';
  osc.frequency.setValueAtTime(from,at);
  osc.frequency.exponentialRampToValueAtTime(to,at+length*.7);
  gain.gain.setValueAtTime(0,at);
  gain.gain.linearRampToValueAtTime(level,at+.004);
  gain.gain.exponentialRampToValueAtTime(.0001,at+length);
  osc.connect(gain);
  osc.start(at);
  osc.stop(at+length+.02);
}

// A slap: noise through a low-pass that closes fast, like a wet mass meeting a surface.
function slap(at,open,close,length,level,pan,q=1.2) {
  const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), gain=voice(pan);
  src.buffer=noise;
  src.playbackRate.value=.7+Math.random()*.3;
  filter.type='lowpass';
  filter.Q.value=q;
  filter.frequency.setValueAtTime(open,at);
  filter.frequency.exponentialRampToValueAtTime(close,at+length);
  gain.gain.setValueAtTime(level,at);
  gain.gain.exponentialRampToValueAtTime(.0001,at+length);
  src.connect(filter).connect(gain);
  src.start(at,Math.random()*.5,length+.05);
}

// A low body thump under the slap, for weight.
function thump(at,from,length,level,pan) {
  const osc=ctx.createOscillator(), gain=voice(pan);
  osc.type='sine';
  osc.frequency.setValueAtTime(from,at);
  osc.frequency.exponentialRampToValueAtTime(from*.45,at+length);
  gain.gain.setValueAtTime(level,at);
  gain.gain.exponentialRampToValueAtTime(.0001,at+length);
  osc.connect(gain);
  osc.start(at);
  osc.stop(at+length+.02);
}

const rand=(a,b)=>a+Math.random()*(b-a);

export const slime={
  // Hitting a wall; strength 0..1.
  splat(strength,pan=0) {
    if (!ready() || !gap('splat',70)) return;
    const t=ctx.currentTime, s=Math.max(.15,Math.min(1,strength));
    slap(t,2600+s*2400,180,.09+s*.16,.35+s*.5,pan);
    thump(t,110+s*40,.08+s*.1,.25+s*.45,pan);
    // The spatter after the slap: a few bubbles popping as the splash settles.
    const pops=2+Math.round(s*4);
    for (let i=0;i<pops;i++) {
      const at=t+.02+Math.random()*(.05+s*.12), f=rand(260,520);
      bubble(at,f,f*rand(2,3.2),rand(.03,.07),rand(.04,.1)*(.5+s),pan+rand(-.2,.2));
    }
  },
  // A drop of ink landing somewhere: a tiny pat.
  drip(pan=0) {
    if (!ready() || !gap('drip',45)) return;
    const t=ctx.currentTime, f=rand(500,900);
    bubble(t,f,f*rand(1.8,2.6),rand(.025,.045),rand(.03,.06),pan);
  },
  // A poke: one round wet blop, higher as the taps add up.
  blop(step=0,pan=0) {
    if (!ready()) return;
    const t=ctx.currentTime, f=200+step*45;
    bubble(t,f,f*2.6,.11,.4,pan);
    slap(t,900,200,.05,.12,pan,.8);
  },
  // Grabbing him: a short sticky squelch.
  squelch(pan=0) {
    if (!ready() || !gap('squelch',90)) return;
    const t=ctx.currentTime;
    slap(t,500,1800,.09,.18,pan,6);
    bubble(t+.03,180,320,.07,.12,pan);
  },
  // Stretching: a soft sticky creak whose pitch rises with the pull (0..1).
  stretch(amount,pan=0) {
    if (!ready() || !gap('stretch',110)) return;
    const t=ctx.currentTime, f=300+amount*900;
    slap(t,f,f*1.6,.07,.05+amount*.08,pan,9);
  },
  // Letting a stretch go: it snaps back with a wet flick.
  snap(amount,pan=0) {
    if (!ready() || amount<.15) return;
    const t=ctx.currentTime, f=160+amount*220;
    bubble(t,f*2.4,f,.12,.18+amount*.25,pan);
    slap(t+.02,3000,300,.08,.1+amount*.2,pan);
  },
  // Bursting into drops: a big wet pop, then a patter of bubbles.
  burst(pan=0) {
    if (!ready()) return;
    const t=ctx.currentTime;
    slap(t,5000,120,.35,.9,pan,.7);
    thump(t,90,.3,.7,pan);
    for (let i=0;i<14;i++) {
      const at=t+.03+Math.random()*.35, f=rand(220,700);
      bubble(at,f,f*rand(2,3.4),rand(.03,.08),rand(.05,.14),rand(-.8,.8));
    }
  },
  // The drops flowing back together into one Vex.
  merge(pan=0) {
    if (!ready()) return;
    const t=ctx.currentTime;
    for (let i=0;i<6;i++) {
      const at=t+i*.05, f=180+i*40;
      bubble(at,f,f*1.8,.08,.12,pan);
    }
  }
};
