// Brush cursor + painterly trail that fades like wet paint.
const PALETTE = ['#f2c14e', '#5f9fd8', '#f4e4c1', '#5fa8b8', '#e89a2c', '#2f5fb3'];

export function initCursor({ mobile, onMove }) {
  const canvas = document.getElementById('trail');
  const ctx = canvas.getContext('2d');
  const cursor = document.querySelector('.cursor');
  const ring = cursor.querySelector('.cursor-ring');
  const dot = cursor.querySelector('.cursor-dot');
  const label = ring.querySelector('em');
  let dpr = Math.min(devicePixelRatio || 1, 1.5);
  let w = 0, h = 0;
  let trailFrames = 0;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    w = innerWidth; h = innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    trailFrames = 0;
  };
  resize();
  addEventListener('resize', resize);

  const pos = { x: w / 2, y: h / 2 }, ringPos = { x: w / 2, y: h / 2 };
  let last = null, hue = 0, moved = false, ringDirty = false;
  const dabs = []; // touch splashes

  if (!mobile) document.body.classList.add('has-cursor');

  addEventListener('pointermove', e => {
    pos.x = e.clientX; pos.y = e.clientY; moved = true; ringDirty = true;
    onMove?.(e.clientX, e.clientY);
  }, { passive: true });

  if (mobile) {
    addEventListener('pointerdown', e => {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + Math.random() * 0.4;
        dabs.push({ x: e.clientX, y: e.clientY, a, r: 0, v: 2 + Math.random() * 3, c: PALETTE[i % PALETTE.length], life: 1 });
      }
      trailFrames = 75;
    }, { passive: true });
  }

  // hover states
  document.addEventListener('pointerover', e => {
    const t = e.target.closest('[data-cursor]');
    cursor.classList.toggle('link', t?.dataset.cursor === 'link');
    cursor.classList.toggle('view', t?.dataset.cursor === 'view');
    label.textContent = t?.dataset.cursor === 'view' ? 'View' : '';
  });

  function bristleSegment(x0, y0, x1, y1, color, speed) {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const width = Math.min(16, 4 + speed * 0.25);
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    for (let b = -3; b <= 3; b++) {
      const o = (b / 3) * width * 0.5 + (Math.random() - 0.5) * 1.2;
      ctx.globalAlpha = 0.22 + Math.random() * 0.2;
      ctx.lineWidth = 0.8 + Math.random() * 1.6;
      ctx.beginPath();
      ctx.moveTo(x0 + nx * o, y0 + ny * o);
      ctx.lineTo(x1 + nx * o, y1 + ny * o);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function update() {
    if (document.hidden) return;

    // only fade/composite the full-screen trail canvas while wet paint is still visible
    if (trailFrames > 0 || dabs.length > 0 || (!mobile && moved)) {
      if (trailFrames > 0) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = 'rgba(0,0,0,0.07)';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
        trailFrames--;
        if (trailFrames === 0 && dabs.length === 0) ctx.clearRect(0, 0, w, h);
      }

      if (!mobile && moved) {
        if (last) {
          const speed = Math.hypot(pos.x - last.x, pos.y - last.y);
          if (speed > 0.5) {
            hue = (hue + speed * 0.004) % PALETTE.length;
            bristleSegment(last.x, last.y, pos.x, pos.y, PALETTE[Math.floor(hue)], speed);
            trailFrames = 75;
          }
        }
        last = { x: pos.x, y: pos.y };
        moved = false;
      }

      for (let i = dabs.length - 1; i >= 0; i--) {
        const d = dabs[i];
        const r0 = d.r;
        d.r += d.v; d.v *= 0.9; d.a += 0.05; d.life -= 0.03;
        const x0 = d.x + Math.cos(d.a - 0.05) * r0, y0 = d.y + Math.sin(d.a - 0.05) * r0;
        const x1 = d.x + Math.cos(d.a) * d.r, y1 = d.y + Math.sin(d.a) * d.r;
        bristleSegment(x0, y0, x1, y1, d.c, 6);
        trailFrames = 75;
        if (d.life <= 0) dabs.splice(i, 1);
      }
    }

    if (!mobile && ringDirty) {
      const dx = pos.x - ringPos.x, dy = pos.y - ringPos.y;
      ringPos.x += dx * 0.18;
      ringPos.y += dy * 0.18;
      dot.style.setProperty('--x', pos.x + 'px'); dot.style.setProperty('--y', pos.y + 'px');
      ring.style.setProperty('--x', ringPos.x.toFixed(1) + 'px'); ring.style.setProperty('--y', ringPos.y.toFixed(1) + 'px');
      if (Math.abs(dx) < 0.08 && Math.abs(dy) < 0.08) ringDirty = false;
    }
  }
  return { update };
}
