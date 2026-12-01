import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { initBooking } from './booking.js';

gsap.registerPlugin(ScrollTrigger);

const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobile = window.matchMedia('(max-width: 860px)').matches || /Mobi|Android/i.test(navigator.userAgent);
const canvas = document.getElementById('webgl');
const fallback = document.getElementById('heroFallback');
const loader = document.getElementById('heroLoader');

function hideLoader() {
  if (!loader) return;
  loader.classList.add('gone');
  setTimeout(() => { loader.hidden = true; }, 700);
}
function useFallback() { canvas.hidden = true; fallback.hidden = false; hideLoader(); }

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

// ---------- Lenis smooth scroll ----------
let lenis = null;
if (!prefersReduced) {
  lenis = new Lenis({ duration: 1.15, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}

// ---------- Shared scroll state (drives the 3D scene when loaded) ----------
// 0–20% lights/silhouette · 20–45% cloth reveal · 45–60% headlights+smoke · 60–80% camera orbit · 80–100% hand-off
const state = { reveal: 0, headlights: 0, smoke: 0.3, spotBoost: 0.3, camT: 0 };
let scene = null;
let raf = null;
let elapsed = 0;
let lastFrame = performance.now();
const progressBar = document.getElementById('progressBar');

const tl = gsap.timeline({
  scrollTrigger: {
    trigger: '#heroSpacer', start: 'top top', end: 'bottom bottom', scrub: 0.6,
    onUpdate: (self) => {
      if (progressBar) progressBar.style.width = `${(self.progress * 100).toFixed(2)}%`;
      if (scene) scene.state = state;
    },
  },
});
tl.to(state, { spotBoost: 1, duration: 0.2, ease: 'none' }, 0)
  .to(state, { reveal: 1, duration: 0.25, ease: 'power1.inOut' }, 0.2)
  .to(state, { headlights: 1, smoke: 0.55, duration: 0.15, ease: 'none' }, 0.45)
  .to(state, { camT: 1, duration: 0.2, ease: 'none' }, 0.6);

// ---------- Lazy-load the 3D hero (keeps first paint + booking unblocked) ----------
function renderLoop() {
  const now = performance.now();
  const dt = Math.min((now - lastFrame) / 1000, 0.05);
  lastFrame = now; elapsed += dt;
  scene.update(dt, elapsed);
  raf = requestAnimationFrame(renderLoop);
}

async function init3D() {
  if (!webglAvailable()) { useFallback(); return; }
  try {
    const { WorkshopScene } = await import('./scene.js');
    scene = new WorkshopScene(canvas, { isMobile, reducedMotion: prefersReduced });
    scene.state = state;
    scene.resize();
    renderLoop();
    // Hide the loader only after the first frame has actually been drawn
    requestAnimationFrame(() => requestAnimationFrame(hideLoader));

    const onResize = () => scene && scene.resize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);

    // Stop rendering entirely once the hero has scrolled away (battery/perf)
    ScrollTrigger.create({
      trigger: '#heroSpacer', start: 'bottom top', end: 'bottom bottom',
      onEnter: () => { if (raf) { cancelAnimationFrame(raf); raf = null; } },
      onLeaveBack: () => { if (!raf) { lastFrame = performance.now(); renderLoop(); } },
    });

    // Pause when the tab is hidden
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (raf) { cancelAnimationFrame(raf); raf = null; } }
      else if (!raf) { lastFrame = performance.now(); renderLoop(); }
    });
  } catch (err) {
    console.warn('3D hero unavailable — using static fallback:', err);
    useFallback();
  }
}

// If the 3D module somehow never resolves, never leave the loader stuck
const loaderGuard = setTimeout(() => { if (!scene) hideLoader(); }, 6000);
const startIdle = window.requestIdleCallback || ((cb) => setTimeout(cb, 120));
startIdle(() => init3D().finally(() => clearTimeout(loaderGuard)), { timeout: 1500 });

// ---------- UI choreography ----------
gsap.to('.hero-ui', {
  opacity: 0, y: -40, ease: 'none',
  scrollTrigger: { trigger: '#heroSpacer', start: '55% bottom', end: 'bottom bottom', scrub: true },
});

// Section reveals (skipped entirely for reduced motion)
if (!prefersReduced) {
  gsap.utils.toArray('.section').forEach((sec) => {
    gsap.from(sec.querySelectorAll('h2, .lead, .card, .intro-panel, .equip li, .reviews blockquote, .form, .gallery-grid figure, .map-frame'), {
      opacity: 0, y: 28, stagger: 0.06, duration: 0.75, ease: 'power2.out',
      scrollTrigger: { trigger: sec, start: 'top 78%' },
    });
  });
}

// ---------- Nav / mobile menu ----------
const burger = document.getElementById('burger');
const menu = document.getElementById('mobileMenu');
burger?.addEventListener('click', () => {
  const open = menu.classList.toggle('open');
  burger.setAttribute('aria-expanded', String(open));
});
menu?.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => menu.classList.remove('open')));

document.querySelectorAll('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href');
    if (id.length > 1 && document.querySelector(id)) {
      e.preventDefault();
      menu?.classList.remove('open');
      if (lenis) lenis.scrollTo(id, { offset: -60 });
      else document.querySelector(id).scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' });
    }
  });
});

// ---------- Before / After compare ----------
const compare = document.getElementById('compare');
const before = document.getElementById('compareBefore');
const handle = document.getElementById('compareHandle');
function setCompare(pct) {
  const p = Math.min(100, Math.max(0, pct));
  // clip-path keeps both layers full-size so the images stay pixel-aligned
  before.style.clipPath = `inset(0 ${(100 - p).toFixed(2)}% 0 0)`;
  handle.style.left = `${p}%`;
  handle.setAttribute('aria-valuenow', String(Math.round(p)));
}
if (compare) {
  let dragging = false;
  const fromEvent = (e) => {
    const r = compare.getBoundingClientRect();
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left;
    setCompare((x / r.width) * 100);
  };
  compare.addEventListener('pointerdown', (e) => { dragging = true; fromEvent(e); });
  window.addEventListener('pointermove', (e) => dragging && fromEvent(e));
  window.addEventListener('pointerup', () => (dragging = false));
  handle.addEventListener('keydown', (e) => {
    const cur = Number(handle.getAttribute('aria-valuenow'));
    if (e.key === 'ArrowLeft') { e.preventDefault(); setCompare(cur - 5); }
    if (e.key === 'ArrowRight') { e.preventDefault(); setCompare(cur + 5); }
  });
}

// ---------- Booking ----------
initBooking();

// ---------- Cleanup ----------
window.addEventListener('pagehide', () => {
  if (raf) cancelAnimationFrame(raf);
  scene?.dispose();
  scene = null;
});
