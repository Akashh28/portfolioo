/* animations.js — drop-in motion layer for the portfolio.
   Works with the existing markup (section ids: home, about, skills, projects,
   github, journey, education, contact). No dependencies.
   Turn any effect off in CONFIG. Respects "reduce motion" settings. */
(() => {
  'use strict';

  const CONFIG = {
    intro: true,         // page-load sequence: nav drops in, name rises letter by letter
    headings: true,      // section headings rise word by word
    reveal: true,        // cards, text, lists reveal on scroll with stagger
    tilt: true,          // 3D tilt + lift on cards (mouse only)
    magnetic: true,      // buttons/links in hero and contact pull toward the cursor
    glow: true,          // soft light that follows the cursor
    aurora: true,        // slow drifting colour background that reacts to mouse + scroll
    heroParallax: true,  // hero drifts and fades as you scroll away
    smoothAnchors: true, // eased scrolling for nav links (uses Lenis too if loaded)
  };

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const EASE = 'cubic-bezier(.16, 1, .3, 1)';
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const raf = requestAnimationFrame;
  const lerp = (a, b, t) => a + (b - a) * t;
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'OPTION']);
  const hasOwnText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
  const outermost = (list) => {
    const set = new Set(list);
    return list.filter((el) => {
      for (let p = el.parentElement; p; p = p.parentElement) if (set.has(p)) return false;
      return true;
    });
  };
  const usesClipText = (el) =>
    [el, ...el.querySelectorAll('*')].some((n) => {
      const cs = getComputedStyle(n);
      return (cs.webkitBackgroundClip || cs.backgroundClip) === 'text' ||
        cs.webkitTextFillColor === 'rgba(0, 0, 0, 0)';
    });

  document.documentElement.classList.add('fx');

  /* ---------- accent colour: reuse the site's own variable if it has one ---------- */
  const rootStyle = getComputedStyle(document.documentElement);
  const accent = ['--accent', '--primary', '--brand', '--color-accent', '--accent-color']
    .map((n) => rootStyle.getPropertyValue(n).trim()).find(Boolean);

  /* ---------- animation helpers (Web Animations API: never fights your CSS transitions) ---------- */
  function reveal(el, delay = 0) {
    el.classList.remove('fx-pre');
    el.animate(
      [{ opacity: 0, translate: '0 40px', scale: 0.97 }, { opacity: 1, translate: '0 0', scale: 1 }],
      { duration: 950, delay, easing: EASE, fill: 'backwards' }
    );
    $$('.fx-chip', el).forEach((chip, i) =>
      chip.animate(
        [{ opacity: 0, translate: '0 14px', scale: 0.85 }, { opacity: 1, translate: '0 0', scale: 1 }],
        { duration: 650, delay: delay + 300 + i * 65, easing: EASE, fill: 'backwards' }
      ));
  }

  function revealHeading(h, base = 0) {
    h.classList.add('is-in');
    const step = h.dataset.fxChars ? 32 : 80;
    $$('.fx-char', h).forEach((c, i) =>
      c.animate(
        [{ translate: '0 115%', rotate: '6deg' }, { translate: '0 0', rotate: '0deg' }],
        { duration: 1000, delay: base + i * step, easing: EASE, fill: 'backwards' }
      ));
  }

  function split(el, chars) {
    el.setAttribute('aria-label', el.textContent.trim().replace(/\s+/g, ' '));
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      if (!node.nodeValue.trim()) return;
      const frag = document.createDocumentFragment();
      node.nodeValue.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(' '); return; }
        const word = document.createElement('span');
        word.className = 'fx-word';
        word.setAttribute('aria-hidden', 'true');
        (chars ? [...part] : [part]).forEach((ch) => {
          const s = document.createElement('span');
          s.className = 'fx-char';
          s.textContent = ch;
          word.append(s);
        });
        frag.append(word);
      });
      node.replaceWith(frag);
    });
    el.classList.add('fx-split');
    if (chars) el.dataset.fxChars = '1';
  }

  /* ---------- locate hero, nav and sections ---------- */
  const ids = ['about', 'skills', 'projects', 'github', 'journey', 'education', 'contact'];
  const sections = ids.map((id) => document.getElementById(id)).filter(Boolean);
  const h1 = document.querySelector('h1');
  const bar = [...document.querySelectorAll('header, nav')].find((b) => !h1 || !b.contains(h1));

  let hero = h1;
  while (hero && hero.parentElement && hero.parentElement !== document.body &&
         !sections.some((s) => hero.parentElement.contains(s))) hero = hero.parentElement;

  /* ---------- build reveal units for each section ---------- */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      if (e.target.classList.contains('fx-split')) revealHeading(e.target);
      else reveal(e.target, e.target._fxDelay || 0);
    });
  }, { threshold: 0, rootMargin: '0px 0px -8% 0px' });

  const cardsForTilt = [];

  sections.forEach((sec) => {
    const heads = $$('h2', sec);
    if (CONFIG.headings) {
      heads.forEach((h) => {
        if (usesClipText(h)) return;
        split(h, false);
        io.observe(h);
      });
    }
    if (!CONFIG.reveal) return;

    const cards = $$('h3', sec).map((h3) => {
      const p = h3.parentElement;
      const isWrapper = p !== sec && p.children.length > 1 &&
        p.querySelectorAll('h3').length === 1 && !p.querySelector('h2');
      if (isWrapper) cardsForTilt.push(p);
      return isWrapper ? p : h3;
    });
    const inCard = (el) => cards.some((c) => c.contains(el));
    const lis = $$('li', sec).filter((li) => !inCard(li));
    const extras = [...$$('form', sec), ...$$('canvas', sec)];
    const leaves = $$('*', sec).filter((el) =>
      !SKIP.has(el.tagName) && hasOwnText(el) && !el.closest('h2'));

    const units = outermost([...cards, ...lis, ...extras, ...leaves])
      .filter((el) => !heads.some((h) => el.contains(h) || h.contains(el)));

    const counts = new Map();
    units.forEach((u) => {
      const n = counts.get(u.parentElement) || 0;
      counts.set(u.parentElement, n + 1);
      u._fxDelay = Math.min(n, 6) * 110;
      u.classList.add('fx-pre');
      $$('li', u).forEach((li) => li.classList.add('fx-chip'));
      io.observe(u);
    });
  });

  /* ---------- tilt ---------- */
  if (CONFIG.tilt && fine) {
    cardsForTilt.forEach((el) => {
      let rect = null;
      let skip = false;
      el.classList.add('fx-tilt');
      el.addEventListener('pointerenter', () => {
        rect = el.getBoundingClientRect();
        skip = rect.width > 560 || rect.height > 420;
      });
      el.addEventListener('pointermove', (e) => {
        if (skip || !rect || e.pointerType !== 'mouse') return;
        const x = (e.clientX - rect.left) / rect.width - 0.5;
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        el.style.transform =
          `perspective(900px) rotateX(${(-y * 7).toFixed(2)}deg) rotateY(${(x * 9).toFixed(2)}deg) translateY(-6px)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
  }

  /* ---------- magnetic buttons ---------- */
  if (CONFIG.magnetic && fine) {
    const contact = document.getElementById('contact');
    const targets = [
      ...(hero ? $$('a, button', hero).filter((a) => !(h1 && h1.contains(a)) && !(bar && bar.contains(a))) : []),
      ...(contact ? $$('a, button', contact) : []),
    ];
    targets.forEach((el) => {
      const s = { x: 0, y: 0, tx: 0, ty: 0, running: false };
      const tick = () => {
        s.x = lerp(s.x, s.tx, 0.18);
        s.y = lerp(s.y, s.ty, 0.18);
        el.style.translate = `${s.x.toFixed(2)}px ${s.y.toFixed(2)}px`;
        if (Math.abs(s.x - s.tx) > 0.05 || Math.abs(s.y - s.ty) > 0.05) raf(tick);
        else { s.running = false; if (!s.tx && !s.ty) el.style.translate = ''; }
      };
      const go = () => { if (!s.running) { s.running = true; raf(tick); } };
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        s.tx = (e.clientX - (r.left + r.width / 2)) * 0.28;
        s.ty = (e.clientY - (r.top + r.height / 2)) * 0.35;
        go();
      });
      el.addEventListener('pointerleave', () => { s.tx = 0; s.ty = 0; go(); });
    });
  }

  /* ---------- aurora + cursor glow (one shared loop) ---------- */
  let aurora = null;
  let glow = null;
  if (CONFIG.aurora) {
    aurora = document.createElement('div');
    aurora.className = 'fx-aurora';
    aurora.setAttribute('aria-hidden', 'true');
    aurora.innerHTML = '<i></i><i></i><i></i>';
    if (accent) aurora.style.setProperty('--fx-c1', accent);
    document.body.prepend(aurora);
  }
  if (CONFIG.glow && fine) {
    glow = document.createElement('div');
    glow.className = 'fx-glow';
    glow.setAttribute('aria-hidden', 'true');
    if (accent) glow.style.setProperty('--fx-c1', accent);
    document.body.prepend(glow);
  }
  if (aurora || glow) {
    let mx = innerWidth / 2, my = innerHeight / 2, gx = mx, gy = my;
    addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY; }, { passive: true });
    const frame = () => {
      gx = lerp(gx, mx, 0.08);
      gy = lerp(gy, my, 0.08);
      if (glow) glow.style.transform = `translate3d(${(gx - 210).toFixed(1)}px, ${(gy - 210).toFixed(1)}px, 0)`;
      if (aurora) {
        const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
        aurora.style.setProperty('--px', (gx / innerWidth - 0.5).toFixed(3));
        aurora.style.setProperty('--py', (gy / innerHeight - 0.5).toFixed(3));
        aurora.style.setProperty('--sp', Math.min(1, scrollY / max).toFixed(3));
      }
      raf(frame);
    };
    raf(frame);
  }

  /* ---------- hero parallax ---------- */
  if (CONFIG.heroParallax && h1) {
    const inner = h1.parentElement;
    let busy = false;
    addEventListener('scroll', () => {
      if (busy) return;
      busy = true;
      raf(() => {
        const y = scrollY, h = innerHeight;
        if (y < h * 1.2) {
          inner.style.translate = `0 ${(y * 0.16).toFixed(1)}px`;
          inner.style.opacity = Math.max(0, 1 - y / (h * 0.85)).toFixed(3);
        }
        busy = false;
      });
    }, { passive: true });
  }

  /* ---------- smooth anchor scrolling (Lenis if present, built-in easing otherwise) ---------- */
  if (CONFIG.smoothAnchors) {
    const lenis = window.Lenis
      ? new window.Lenis({ duration: 1.15, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)) })
      : null;
    if (lenis) { const loop = (t) => { lenis.raf(t); raf(loop); }; raf(loop); }

    let gliding = 0;
    const glide = (to, dur = 1100) => {
      const from = scrollY, d = to - from, t0 = performance.now(), id = ++gliding;
      const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
      const cancel = () => { gliding++; };
      ['wheel', 'touchstart', 'keydown'].forEach((ev) => addEventListener(ev, cancel, { once: true, passive: true }));
      const step = (now) => {
        if (id !== gliding) return;
        const p = Math.min(1, (now - t0) / dur);
        scrollTo({ top: from + d * ease(p), behavior: 'instant' });
        if (p < 1) raf(step);
      };
      raf(step);
    };

    document.addEventListener('click', (e) => {
      const a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href').slice(1);
      const target = id && document.getElementById(id);
      if (!target) return;
      e.preventDefault();
      const pos = bar ? getComputedStyle(bar).position : '';
      const offset = bar && (pos === 'fixed' || pos === 'sticky') ? bar.offsetHeight + 8 : 0;
      const y = id === 'home' ? 0 : Math.max(0, target.getBoundingClientRect().top + scrollY - offset);
      if (lenis) lenis.scrollTo(y, { duration: 1.3 }); else glide(y);
      history.replaceState(null, '', '#' + id);
    });
  }

  /* ---------- intro sequence ---------- */
  if (CONFIG.intro && h1) {
    const heroLeaves = outermost(
      $$('*', hero).filter((el) =>
        el !== h1 && !h1.contains(el) && !(bar && bar.contains(el)) && !SKIP.has(el.tagName) &&
        (hasOwnText(el) || /^(IMG|CANVAS|PICTURE|VIDEO)$/.test(el.tagName)))
    );
    heroLeaves.forEach((el) => el.classList.add('fx-pre'));
    const splitHero = CONFIG.headings && !usesClipText(h1);
    if (splitHero) split(h1, true); else h1.classList.add('fx-pre');

    const play = () => {
      if (bar) {
        bar.animate(
          [{ translate: '0 -100%', opacity: 0 }, { translate: '0 0', opacity: 1 }],
          { duration: 1000, delay: 100, easing: EASE, fill: 'backwards' }
        );
      }
      if (splitHero) revealHeading(h1, 250); else reveal(h1, 250);
      heroLeaves.forEach((el, i) => reveal(el, 750 + i * 120));
    };
    Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise((r) => setTimeout(r, 900))])
      .then(() => raf(play));
  }
})();
