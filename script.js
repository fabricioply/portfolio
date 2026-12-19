// --- Arcade idle preview canvas ---
(function () {
  const c = document.getElementById('arcade-canvas');
  if (!c) return;
  const ctx = c.getContext('2d');
  function sz() { const r = c.parentElement.getBoundingClientRect(); c.width = r.width; c.height = r.height; }
  sz(); addEventListener('resize', sz);
  const bugs = [];
  for (let i = 0; i < 10; i++) bugs.push({
    x: Math.random(), y: Math.random(), r: 8 + Math.random() * 10,
    vx: (Math.random() - .5) * .0016, vy: (Math.random() - .5) * .0016,
    hue: 250 + Math.random() * 40
  });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let animation;
  let visible = false;
  function loop() {
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.strokeStyle = 'rgba(237,233,227,0.04)';
    for (let gx = 0; gx < c.width; gx += 26) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, c.height); ctx.stroke(); }
    for (let gy = 0; gy < c.height; gy += 26) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(c.width, gy); ctx.stroke(); }
    bugs.forEach(b => {
      b.x += b.vx; b.y += b.vy;
      if (b.x < 0 || b.x > 1) b.vx *= -1;
      if (b.y < 0 || b.y > 1) b.vy *= -1;
      const px = b.x * c.width, py = b.y * c.height;
      ctx.beginPath();
      for (let j = 0; j < 6; j++) {
        const ang = (Math.PI * 2 / 6) * j;
        const ex = px + Math.cos(ang) * b.r, ey = py + Math.sin(ang) * b.r;
        if (j === 0) ctx.moveTo(ex, ey); else ctx.lineTo(ex, ey);
      }
      ctx.closePath();
      ctx.fillStyle = `hsla(${b.hue},70%,60%,0.18)`;
      ctx.fill();
    });
    if (visible && !reduced.matches) animation = requestAnimationFrame(loop);
  }
  function restart() {
    cancelAnimationFrame(animation);
    loop();
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    restart();
  }).observe(c);
  reduced.addEventListener('change', restart);
  addEventListener('resize', restart);
})();
