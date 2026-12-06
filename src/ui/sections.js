import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { collection, img } from '../data.js';

const $ = (s, r = document) => r.querySelector(s);

// ---------------------------------------------------------------- lightbox
export function initLightbox({ lenis }) {
  const lb = $('#lightbox'), lbImg = $('.lb-frame img', lb), lbFrame = $('.lb-frame', lb);
  const cap = $('figcaption strong', lb), capY = $('figcaption span', lb);
  let cur = 0, open = false;
  const show = (i, dir = 0) => {
    cur = (i + collection.length) % collection.length;
    const a = collection[cur];
    const tl = gsap.timeline();
    if (open && dir) tl.to(lbFrame, { x: -dir * 80, opacity: 0, duration: 0.35, ease: 'power2.in' });
    tl.add(() => {
      lbImg.src = img(a.key, 'md');
      const hd = new Image(); hd.src = img(a.key, 'hd'); hd.onload = () => { if (collection[cur] === a) lbImg.src = hd.src; };
      lbImg.alt = `${a.title}, ${a.year}`;
      cap.textContent = a.title; capY.textContent = `${a.place} · ${a.year}`;
    });
    if (open && dir) tl.fromTo(lbFrame, { x: dir * 80, opacity: 0 }, { x: 0, opacity: 1, duration: 0.6, ease: 'expo.out' });
  };
  const openAt = i => {
    show(i);
    lb.hidden = false; open = true; lenis?.stop();
    lbFrame.classList.add('brush');
    gsap.fromTo(lb, { opacity: 0 }, { opacity: 1, duration: 0.5 });
    gsap.fromTo(lbFrame, { '--reveal': 0, scale: 0.92, rotate: -2 }, { '--reveal': 1, scale: 1, rotate: 0, duration: 1.4, ease: 'power3.inOut' });
    gsap.from('#lightbox figcaption', { opacity: 0, y: 20, delay: 0.6, duration: 1 });
    $('.lb-close').focus();
  };
  const close = () => gsap.to(lb, { opacity: 0, duration: 0.45, onComplete: () => { lb.hidden = true; open = false; lenis?.start(); } });
  $('.lb-close').addEventListener('click', close);
  $('.lb-prev').addEventListener('click', () => show(cur - 1, -1));
  $('.lb-next').addEventListener('click', () => show(cur + 1, 1));
  lb.addEventListener('click', e => { if (e.target === lb) close(); });
  addEventListener('keydown', e => {
    if (!open) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowRight') show(cur + 1, 1);
    if (e.key === 'ArrowLeft') show(cur - 1, -1);
  });
  let sx = null;
  lb.addEventListener('touchstart', e => (sx = e.touches[0].clientX), { passive: true });
  lb.addEventListener('touchend', e => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx;
    if (Math.abs(dx) > 50) show(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    sx = null;
  });
  return openAt;
}

// ---------------------------------------------------------------- thanks
export function initThanks() {
  const t = $('.thanks-title');
  t.classList.add('brush');
  gsap.set(t, { '--reveal': 0 });
  gsap.to(t, { '--reveal': 1, duration: 2, ease: 'power2.inOut', scrollTrigger: { trigger: t, start: 'top 85%', once: true } });
  ScrollTrigger.create({ trigger: '.thanks', start: 'top 55%', once: true, onEnter: () => $('.thanks').classList.add('in') });
  gsap.from('.thanks .eyebrow, .credits, .back-top', { opacity: 0, y: 20, stagger: 0.2, duration: 1.4, scrollTrigger: { trigger: '.thanks', start: 'top 70%', once: true } });
}
export { SplitText };
