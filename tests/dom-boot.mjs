/**
 * Shared jsdom bootstrap: loads index.html, stubs the browser APIs jsdom lacks,
 * then executes the real src/main.js so tests assert on actual behaviour.
 */
import { readFileSync } from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';

const GLOBAL_KEYS = ['window', 'document', 'navigator', 'location', 'history', 'HTMLElement', 'HTMLCanvasElement',
  'Element', 'Node', 'Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'FormData', 'localStorage',
  'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'matchMedia', 'ResizeObserver',
  'IntersectionObserver', 'DOMParser', 'CSS', 'Window', 'Document', 'EventTarget', 'HTMLFormElement',
  'HTMLInputElement', 'HTMLSelectElement', 'HTMLTextAreaElement', 'PointerEvent', 'TouchEvent'];

export async function bootDom({ reducedMotion = false, mobile = false, webgl = false } = {}) {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, {
    url: 'http://localhost:4173/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    virtualConsole: new VirtualConsole(), // swallow "Not implemented" noise
  });
  const { window } = dom;
  const calls = { scrollIntoView: 0, scrollTo: 0 };

  window.scrollTo = () => { calls.scrollTo++; };
  window.HTMLElement.prototype.scrollIntoView = function () { calls.scrollIntoView++; };
  window.HTMLCanvasElement.prototype.getContext = () => (webgl ? {} : null);
  window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } };
  if (!webgl) window.WebGLRenderingContext = undefined;
  window.matchMedia = (query) => {
    const matches = /prefers-reduced-motion:\s*reduce/.test(query) ? reducedMotion
      : /max-width/.test(query) ? mobile : false;
    return { matches, media: query, onchange: null, addListener() {}, removeListener() {},
      addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false };
  };

  for (const key of GLOBAL_KEYS) {
    if (window[key] === undefined) continue;
    try { Object.defineProperty(globalThis, key, { value: window[key], writable: true, configurable: true }); }
    catch { /* getter-only Node globals (navigator) — window.* lookups still resolve */ }
  }

  await import('../src/main.js');
  await new Promise((r) => setTimeout(r, 1400)); // idle bootstrap + loader timeouts settle

  return {
    window,
    dom,
    calls,
    $: (sel) => window.document.querySelector(sel),
    $$: (sel) => [...window.document.querySelectorAll(sel)],
    fire(el, type, init = {}) {
      const Ctor = type.startsWith('key') ? window.KeyboardEvent : type === 'submit' ? window.Event : window.MouseEvent;
      el.dispatchEvent(new Ctor(type, { bubbles: true, cancelable: true, ...init }));
    },
    async scrollTrigger() { return (await import('gsap/ScrollTrigger')).ScrollTrigger; },
    close: () => window.close(),
  };
}

export const collect = (results) => {
  let failed = 0;
  for (const [status, name] of results) { console.log(`${status}  ${name}`); if (status === 'FAIL') failed++; }
  return { failed, total: results.length };
};
