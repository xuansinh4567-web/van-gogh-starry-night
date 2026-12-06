import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { Engine } from './stage/Engine.js';
import { Gallery } from './stage/gallery.js';
import { chain } from './data.js';
import { initCursor } from './ui/cursor.js';
import { initMusic } from './ui/music.js';
import { initOverlay } from './ui/overlay.js';
import { initLightbox, initThanks } from './ui/sections.js';

gsap.registerPlugin(ScrollTrigger, SplitText);

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 768;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

history.scrollRestoration = 'manual';
scrollTo(0, 0);
document.body.classList.add('loading', 'intro-pending');

// ------------------------------------------------------------- core systems
const gallery = new Gallery($('#gallery'), { mobile });
const engine = new Engine($('#stage'), { mobile, reducedMotion: reduced, gallery });
const cursor = initCursor({ mobile, onMove: (x, y) => engine.setPointer(x, y) });
initMusic($('.sound'));

const lenis = new Lenis({ lerp: reduced ? 1 : 0.08, smoothWheel: true, syncTouch: false });
lenis.stop();
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add(time => { lenis.raf(time * 1000); engine.render(); cursor.update(); });
gsap.ticker.lagSmoothing(0);

// ------------------------------------------------------------- museum film (scroll → timeline units)
const museum = $('#museum');
const U = engine.timeline.total;
museum.style.height = `${(U + 1) * 100}vh`;
const unitsToY = P => museumST.start + (P / U) * (museumST.end - museumST.start);
const goto = (P, opts = {}) => {
  engine.prefetchFor(P);
  return lenis.scrollTo(unitsToY(P), { duration: 2.4, easing: t => 1 - Math.pow(1 - t, 4), ...opts });
};

const openArt = initLightbox({ lenis });
const overlay = initOverlay({ engine, onOpenArt: openArt, onGoto: goto });
const museumST = ScrollTrigger.create({
  trigger: museum, start: 'top top', end: 'bottom bottom',
  onUpdate: s => { engine.P = s.progress * U; overlay(engine.P); },
  onRefresh: s => { engine.P = s.progress * U; overlay(engine.P); },
});

if (import.meta.env.DEV) {
  window.__app = { lenis, engine, gallery };
  window.goU = P => lenis.scrollTo(unitsToY(P), { immediate: true, force: true });
}

// nav
const navTargets = { walk: () => engine.segStart('walk') + 0.3, life: () => engine.segStart('hold', 0) + 0.3, legacy: () => engine.segStart('hold', 2) + 0.3 };
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  e.preventDefault();
  if (a.dataset.go) return goto(navTargets[a.dataset.go]());
  const target = $(a.getAttribute('href'));
  if (target === museum) return goto(0.6);
  if (target) lenis.scrollTo(target, { duration: 2.4, easing: t => 1 - Math.pow(1 - t, 4) });
}));
const bar = $('.nav-progress i');
ScrollTrigger.create({ start: 0, end: 'max', onUpdate: s => bar.style.setProperty('--sp', s.progress.toFixed(4)) });

// ------------------------------------------------------------- loader
async function load() {
  const pctEl = $('.loader-pct span');
  const ring = $('#loader');
  const pic = n => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = `/img/${n}.webp`; });
  const tasks = [
    document.fonts.ready,
    gallery.load(),
    engine.loadTexture(chain[0].key),
    ...['selfportrait-md', 'starry-full-md', 'starry-sm', 'selfportrait-sm'].map(pic),
  ];
  let done = 0;
  const shown = { v: 0 };
  tasks.forEach(p => p.then(() => {
    done++;
    gsap.to(shown, { v: done / tasks.length, duration: 0.6, onUpdate: () => {
      pctEl.textContent = Math.round(shown.v * 100);
      ring.style.setProperty('--p', shown.v);
    } });
  }));
  await Promise.all([Promise.all(tasks), new Promise(r => setTimeout(r, reduced ? 300 : 2600))]);
  await new Promise(r => setTimeout(r, 300));
  // Brush-wipe the loader away to reveal the starry sky, then start the single animated hero intro seamlessly
  const wipeDur = reduced ? 0.3 : 1.35;
  let introStarted = false;
  const startIntro = () => {
    if (introStarted) return;
    introStarted = true;
    document.body.classList.remove('intro-pending');
    heroIntro();
  };
  const wipe = gsap.to(ring, {
    '--out': 1,
    duration: wipeDur,
    ease: 'power2.inOut',
    onUpdate() { if (!introStarted && this.progress() >= 0.78) startIntro(); },
  });
  await wipe;
  startIntro();
  ring.remove();
  document.body.classList.remove('loading');
  lenis.start();
  if (!reduced) setTimeout(() => engine.warmMode(1), 800);
}

// ------------------------------------------------------------- hero
function heroIntro() {
  const sub = SplitText.create('.hero-sub', { type: 'chars' });
  const lat = SplitText.create('.latin', { type: 'chars' });
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.from('.nav', { opacity: 0, duration: 0.9, ease: 'power2.out' }, 0.2)
    .from('.nav > *', { opacity: 0, y: -20, stagger: 0.1, duration: 1.2 }, 0.25)
    .from('.rays', { scale: 0, opacity: 0, duration: 2.4 }, 0)
    .from('.hero-portrait img', { opacity: 0, scale: 1.18, filter: 'blur(10px)', duration: 2.2, clearProps: 'filter' }, 0.1)
    .from('.hero-frame', { xPercent: -80, yPercent: 30, rotate: -38, scale: 0.7, opacity: 0, duration: 2.2 }, 0.35)
    .from('.hero-title b', { yPercent: 120, rotate: 14, opacity: 0, stagger: 0.07, duration: 1.6 }, 0.7)
    .from('.arc-text text', { opacity: 0, letterSpacing: '0.6em', duration: 2.2 }, 0.9)
    .from(sub.chars, { opacity: 0, y: 24, rotate: 8, stagger: 0.025, duration: 1.2 }, 1.2)
    .from('.pill-1', { scaleX: 0, transformOrigin: 'left center', duration: 1.6 }, 1.1)
    .from('.pill-2, .pill-3', { scaleX: 0, transformOrigin: 'right center', duration: 1.6, stagger: 0.15 }, 1.2)
    .from(lat.chars, { opacity: 0, stagger: 0.03, duration: 0.8, ease: 'power1.out' }, 1.5)
    .from('.bokeh', { scale: 0, opacity: 0, stagger: 0.15, duration: 1.4, ease: 'back.out(2)' }, 1.6)
    .from('.scroll-cue', { opacity: 0, y: 20, duration: 1.2 }, 2);

  if (!mobile) {
    const layers = [['.hero-frame', 26], ['.hero-portrait', -14], ['.hero-title', 10], ['.pill', -20], ['.latin', 8]];
    const qs = layers.map(([s, k]) => [gsap.quickTo(s, 'x', { duration: 1.2, ease: 'power3' }), gsap.quickTo(s, 'y', { duration: 1.2, ease: 'power3' }), k]);
    addEventListener('pointermove', e => {
      if (scrollY > innerHeight) return;
      const nx = e.clientX / innerWidth - 0.5, ny = e.clientY / innerHeight - 0.5;
      qs.forEach(([qx, qy, k]) => { qx(nx * k); qy(ny * k); });
    });
  }

  const out = gsap.timeline({ scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 0.8 } });
  out.to('.hero-frame', { xPercent: -70, yPercent: -40, rotate: -28, opacity: 0, ease: 'none' }, 0)
    .to('.hero-portrait', { yPercent: -18, scale: 1.12, opacity: 0, ease: 'none' }, 0)
    .to('.hero-title b', { yPercent: i => -60 - (i % 3) * 40, xPercent: i => (i - 3) * 22, rotate: i => (i - 3) * 9, opacity: 0, stagger: 0.02, ease: 'none' }, 0)
    .to('.hero-sub, .latin, .scroll-cue', { opacity: 0, y: -40, ease: 'none' }, 0)
    .to('.pill-1', { xPercent: -100, ease: 'none' }, 0)
    .to('.pill-2, .pill-3', { xPercent: 100, ease: 'none' }, 0)
    .to('.bokeh', { x: 80, opacity: 0, ease: 'none' }, 0);
}

// the finale dims gently behind the epilogue
ScrollTrigger.create({ trigger: '#thanks', start: 'top bottom', end: 'top top', scrub: true, onUpdate: s => (engine.dim = 1 - s.progress * 0.38) });

initThanks();
load();
addEventListener('load', () => ScrollTrigger.refresh());
