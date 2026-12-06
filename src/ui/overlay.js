// HTML layers that ride on top of the WebGL film: catalogue during the museum walk,
// painting captions and the story panels (life, legacy, stats) inside each painting.
import { chain, collection } from '../data.js';

const $ = (s, r = document) => r.querySelector(s);
const clamp01 = x => Math.max(0, Math.min(1, x));

const splitTitle = title => {
  let k = 0;
  return title.split(' ').map(w => `<span class="w">${[...w].map(c => `<span class="char" style="--i:${k++}">${c}</span>`).join('')}</span>`).join(' ');
};

function panelHTML(c) {
  const head = `<p class="pk">${c.type === 'legacy' ? `Legacy · ${c.num}` : c.type === 'stats' ? 'Legacy' : 'Life'}</p><h4>${c.heading ?? c.year}</h4>`;
  let body = '';
  if (c.type === 'timeline') body = `<ol class="ptl">${c.items.map(([y, t], i) => `<li style="--i:${i}"><b>${y}</b><span>${t}</span></li>`).join('')}</ol>`;
  if (c.type === 'legacy') body = `<span class="pnum">${c.num}</span><p class="ptext" style="--i:1">${c.text}</p>`;
  if (c.type === 'quote') body = `<p class="ptext" style="--i:0">${c.lead}</p><blockquote style="--i:1">“${c.quote}”<cite>— ${c.cite}</cite></blockquote>`;
  if (c.type === 'stats') body = `<div class="pstats">${c.stats.map(([n, s, l], i) => `<div style="--i:${i}"><b data-n="${n}" data-s="${s}">0</b><span>${l}</span></div>`).join('')}</div><p class="ptext" style="--i:4">${c.text}</p>`;
  return head + body;
}

export function initOverlay({ engine, onOpenArt, onGoto }) {
  const caps = $('#captions'), panels = $('#panels'), dots = $('#scene-dots');
  const cat = $('#catalogue'), np = $('#now-passing');
  const { segs } = engine.timeline;

  // catalogue
  $('.cat-list', cat).innerHTML = collection.map((p, i) => `<li><button type="button" data-i="${i}" data-cursor="link"><i>${String(i + 1).padStart(2, '0')}</i><span>${p.title}</span><em>${p.year}</em></button></li>`).join('');
  cat.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) onOpenArt(+b.dataset.i); });
  const catItems = [...cat.querySelectorAll('li')];

  // captions & panels per chain painting
  const holds = chain.map((_, i) => segs.find(s => s.type === 'hold' && s.i === i));
  const capEls = chain.map((s, i) => {
    const el = document.createElement('article');
    el.className = 'cap';
    el.innerHTML = `<p class="k">${s.kicker}</p><h3>${splitTitle(s.title)}</h3><p class="m">${s.meta}</p><p class="l">${s.line}</p><span class="num">${String(i + 1).padStart(2, '0')}</span>`;
    caps.appendChild(el);
    return el;
  });
  const panelEls = chain.map(s => {
    const el = document.createElement('section');
    el.className = `panel panel-${s.content.type}`;
    el.innerHTML = panelHTML(s.content);
    panels.appendChild(el);
    return el;
  });
  const counted = new Set();

  // scene dots
  const dotEls = chain.map((s, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.cursor = 'link'; b.style.setProperty('--c', s.swatch);
    b.setAttribute('aria-label', s.title);
    b.innerHTML = `<span>${s.title}</span>`;
    b.addEventListener('click', () => onGoto(holds[i].start + holds[i].len * 0.35));
    dots.appendChild(b);
    return b;
  });

  const last = new Map();
  const setA = (el, a) => {
    const prev = last.get(el) ?? -1;
    if (Math.abs(prev - a) < 0.002) return;
    last.set(el, a);
    el.style.setProperty('--a', a.toFixed(3));
    el.classList.toggle('on', a > 0.001);
  };

  const npTitle = $('strong', np), npSub = $('em', np);
  let lastNear = -2, lastActive = -2, lastCapBg = -1, lastDotsOn = false;
  const walk = segs.find(s => s.type === 'walk');
  return function update(P) {
    // catalogue: fades in while walking through the hall
    const ca = clamp01((P - walk.start - 0.15) / 0.5) * clamp01((walk.end - 0.1 - P) / 0.5);
    setA(cat, ca);
    const st = engine.segmentAt(P);   // fresh — engine.state lags one frame behind the scroll
    const near = st.seg?.type === 'walk' ? engine.gallery.nearest(st.t) : -1;
    if (near !== lastNear) {
      lastNear = near;
      catItems.forEach((li, i) => li.classList.toggle('active', i === near));
      if (near >= 0) { npTitle.textContent = collection[near].title; npSub.textContent = `${collection[near].place} · ${collection[near].year}`; }
    }
    setA(np, near >= 0 ? ca : 0);

    let maxA = 0, active = -1;
    holds.forEach((h, i) => {
      const a = clamp01((P - (h.start - 0.22)) / 0.3) * clamp01((h.end + 0.12 - P) / 0.28);
      const pa = clamp01((P - (h.start - 0.05)) / 0.3) * clamp01((h.end + 0.05 - P) / 0.25);
      setA(capEls[i], a);
      setA(panelEls[i], pa);
      if (pa > 0.6 && !counted.has(i)) { counted.add(i); countUp(panelEls[i]); }
      if (a > maxA) { maxA = a; }
      if (P >= h.start - 0.6 && P < h.end + 0.6) active = i;
    });
    const capBg = Math.max(maxA, ca);
    if (Math.abs(capBg - lastCapBg) >= 0.002) { lastCapBg = capBg; caps.style.setProperty('--cap-bg', capBg.toFixed(3)); }
    if (active !== lastActive) { lastActive = active; dotEls.forEach((b, i) => b.classList.toggle('active', i === active)); }
    const dotsOn = P > holds[0].start - 0.3 && P < holds[holds.length - 1].end + 0.3;
    if (dotsOn !== lastDotsOn) { lastDotsOn = dotsOn; dots.classList.toggle('on', dotsOn); }
  };
}

function countUp(panel) {
  panel.querySelectorAll('b[data-n]').forEach(b => {
    const n = +b.dataset.n, s = b.dataset.s, t0 = performance.now();
    const tick = now => {
      const k = Math.min(1, (now - t0) / 2200), e = 1 - Math.pow(1 - k, 3);
      b.textContent = Math.round(n * e).toLocaleString('en-US') + s;
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
