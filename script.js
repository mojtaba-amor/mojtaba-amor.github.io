/*
 * Portfolio de Mojtaba Amor
 * JavaScript sans dépendance. Compatible avec la CSP du site (aucun script
 * ni style en ligne). Le texte est toujours inséré avec textContent, jamais
 * avec innerHTML.
 */
(() => {
  'use strict';

  const root = document.documentElement;
  root.classList.add('js');

  const qs = (selector, scope = document) => scope.querySelector(selector);
  const qsa = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /* ---------- Menu mobile ---------- */
  function initMenu() {
    const button = qs('.menu-btn');
    const nav = qs('#nav');
    if (!button || !nav) return;

    const setOpen = (open) => {
      nav.classList.toggle('is-open', open);
      button.setAttribute('aria-expanded', String(open));
    };

    button.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
    nav.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('.nav__link')) setOpen(false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.classList.contains('is-open')) {
        setOpen(false);
        button.focus();
      }
    });
    document.addEventListener('click', (event) => {
      if (!(event.target instanceof Node)) return;
      if (nav.classList.contains('is-open') && !nav.contains(event.target) && !button.contains(event.target)) {
        setOpen(false);
      }
    });
    window.matchMedia('(min-width: 721px)').addEventListener('change', (event) => {
      if (event.matches) setOpen(false);
    });
  }

  /* ---------- « Accueil » et le nom : retour tout en haut de la page ---------- */
  function initHomeLinks() {
    qsa('a[href="#accueil"]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        window.scrollTo({ top: 0 });
        history.replaceState(null, '', window.location.pathname + window.location.search);
      });
    });
  }

  /* ---------- Lien actif dans la navigation ---------- */
  function initActiveLink() {
    if (!('IntersectionObserver' in window)) return;
    const links = new Map(
      qsa('.nav__link[href^="#"]').map((link) => [link.getAttribute('href').slice(1), link])
    );
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        links.forEach((link) => link.removeAttribute('aria-current'));
        const active = links.get(entry.target.id);
        if (active) active.setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });

    links.forEach((_, id) => {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    });
  }

  /* ---------- Terminal d’accueil : les commandes se tapent une à une ---------- */
  async function initTerminal() {
    const terminal = qs('.terminal');
    if (!terminal || prefersReducedMotion()) return;

    const lines = qsa('.terminal__line', terminal);
    const cursor = qs('.terminal__cursor', terminal);
    lines.forEach((line) => line.classList.add('is-pending'));

    await sleep(350);
    for (const line of lines) {
      line.classList.remove('is-pending');
      const command = qs('.terminal__cmd', line);
      if (command) {
        const text = command.textContent ?? '';
        command.textContent = '';
        if (cursor) line.appendChild(cursor);
        for (const character of text) {
          command.textContent += character;
          await sleep(45);
        }
        await sleep(300);
      } else {
        await sleep(160);
      }
    }
    // Le curseur finit sur la dernière ligne, comme dans le HTML d’origine.
    const last = lines[lines.length - 1];
    if (cursor && last) last.appendChild(cursor);
  }

   /* ---------- Captures : seules les images qui existent sont affichées ---------- */
  // Ouvre la fenêtre d’agrandissement (définie dans initLightbox).
  let openLightbox = () => {};

  // container .project__shots -> [{ src, alt }] : captures 4 à 7, visibles en agrandissant.
  const extraShots = new WeakMap();
  // container .project__shots -> nombre de captures principales encore en cours de chargement.
  const pendingShots = new WeakMap();

  // Met en page les captures d’un projet selon leur nombre (1, 2 ou 3)
  // et affiche « +N » sur la dernière s’il existe d’autres captures.
  function layoutShots(container) {
    const loaded = qsa('.shot.is-loaded', container);
    container.dataset.count = String(loaded.length);
    qsa('.shot__more', container).forEach((badge) => badge.remove());
    const extra = (extraShots.get(container) ?? []).length;
    const last = loaded[loaded.length - 1];
    if (extra && last) {
      const badge = document.createElement('span');
      badge.className = 'shot__more';
      badge.setAttribute('aria-hidden', 'true');
      badge.textContent = `+${extra}`;
      last.append(badge);
    }
    // Tout est chargé et aucune capture n’existe : on masque le bloc.
    if (!pendingShots.get(container) && !loaded.length) container.hidden = true;
  }

  function initShots() {
    qsa('.project__shots').forEach((container) => {
      const shots = qsa('.shot', container);
      pendingShots.set(container, shots.length);
      const done = (shot, ok) => {
        if (ok) {
          shot.classList.add('is-loaded');
          shot.disabled = false;
        } else {
          shot.remove();
        }
        pendingShots.set(container, (pendingShots.get(container) ?? 1) - 1);
        layoutShots(container);
      };
      shots.forEach((shot) => {
        const img = qs('.shot__img', shot);
        if (!img) { done(shot, false); return; }
        if (img.complete) {
          done(shot, img.naturalWidth > 0);
        } else {
          img.addEventListener('load', () => done(shot, true), { once: true });
          img.addEventListener('error', () => done(shot, false), { once: true });
        }
      });
    });
  }

  /* ---------- Captures supplémentaires (4 à 7) : trouvées seulement si l’image existe ---------- */

  const probeImage = (url) => new Promise((resolve) => {
    const probe = new Image();
    probe.onload = () => resolve(probe.naturalWidth > 0);
    probe.onerror = () => resolve(false);
    probe.src = url;
  });

  async function initExtraShots() {
    const containers = qsa('.project__shots[data-extra]');
    await Promise.all(containers.map(async (container) => {
      let list;
      try { list = JSON.parse(container.dataset.extra ?? '[]'); } catch { return; }
      if (!Array.isArray(list)) return;

      // Sécurité : seuls des noms de fichier simples (lettres, chiffres, tirets) sont acceptés.
      const valid = list.filter((item) => Array.isArray(item) && /^[a-z0-9-]+$/.test(String(item[0])));
      const checked = await Promise.all(valid.map(async ([name, alt]) => ({
        src: `images/${name}.png`, alt: String(alt), ok: await probeImage(`images/${name}.png`),
      })));
      const found = checked.filter((item) => item.ok).map(({ src, alt }) => ({ src, alt }));
      if (!found.length) return;
         extraShots.set(container, found);
      layoutShots(container);
    }));
  }

    /* ---------- Bouton « Détails et plus » à la fin du résumé de chaque projet ---------- */
  function initMoreButtons() {
    qsa('.project').forEach((project) => {
      const text = qs('.project__text', project);
      if (!text || qs('.project__more', project)) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'project__more';
      button.textContent = '  Détails';
      text.append(' ', button);
    });
  }
  /* ---------- « Détails et plus » : toutes les captures d’un projet ---------- */
  function initGallery() {
    const dialog = qs('#gallery');
    if (!(dialog instanceof HTMLDialogElement) || typeof dialog.showModal !== 'function') return;

    const title = qs('.gallery__title', dialog);
    const grid = qs('.gallery__grid', dialog);
    const empty = qs('.gallery__empty', dialog);
    const details = qs('.gallery__details', dialog);
    const closeButton = qs('.gallery__close', dialog);
    if (!title || !grid || !empty || !closeButton) return;

    let opener = null;

    document.addEventListener('click', (event) => {
      if (!(event.target instanceof Element)) return;
      const trigger = event.target.closest('.project__more');
      if (!trigger) return;
      const project = trigger.closest('.project');
      const container = project ? qs('.project__shots', project) : null;
      const heading = project ? qs('.project__title', project) : null;
      if (!container || !heading) return;

      const items = [
        ...qsa('.shot.is-loaded', container).map((node) => {
          const img = qs('.shot__img', node);
          return { src: img.currentSrc || img.src, alt: img.alt };
        }),
        ...(extraShots.get(container) ?? []),
      ];

      title.textContent = heading.textContent;
        if (details) {
        details.replaceChildren();
        const source = qs('.project__details', project);
        if (source) qsa('p', source).forEach((p) => details.append(p.cloneNode(true)));
        details.hidden = !source;
      }
      grid.replaceChildren();
      empty.hidden = items.length > 0;
      items.forEach((item, position) => {
        const url = new URL(item.src, window.location.href);
        if (url.origin !== window.location.origin) return;
        const li = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'gallery__item';
        button.setAttribute('aria-label', `Agrandir la capture : ${item.alt}`);
        const img = document.createElement('img');
        img.className = 'gallery__img';
        img.src = url.href;
        img.alt = item.alt;
        img.loading = 'lazy';
        button.append(img);
        button.addEventListener('click', () => openLightbox(items, position, button));
        li.append(button);
        grid.append(li);
      });
      opener = trigger;
      dialog.showModal();
    });

    closeButton.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => { grid.replaceChildren(); if (opener) opener.focus(); });
  }

  /* ---------- Fenêtres de certificats (ex. les 6 attestations RGPD) ---------- */
  function initCertDialogs() {
    qsa('[data-opens]').forEach((trigger) => {
      const dialog = document.getElementById(trigger.dataset.opens ?? '');
      if (!(dialog instanceof HTMLDialogElement) || typeof dialog.showModal !== 'function') return;
      trigger.addEventListener('click', () => dialog.showModal());
      qs('.gallery__close', dialog)?.addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
      dialog.addEventListener('close', () => trigger.focus());
    });
  }

  /* ---------- Filtres des projets ---------- */
  function initFilters() {
    const buttons = qsa('.filter');
    const projects = qsa('.project');
    const count = qs('#count');
    if (!buttons.length) return;

    const apply = (filter) => {
      let visible = 0;
      projects.forEach((project) => {
        const categories = (project.dataset.cat ?? '').split(' ');
        const show = filter === 'all' || categories.includes(filter);
        project.hidden = !show;
        if (show) visible += 1;
      });
      if (count) {
        count.textContent = `${visible} projet${visible > 1 ? 's' : ''} affiché${visible > 1 ? 's' : ''}`;
      }
    };

    buttons.forEach((button) => {
      button.addEventListener('click', () => {
        buttons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
        apply(button.dataset.filter ?? 'all');
      });
    });
  }

  /* ---------- Capture agrandie (élément <dialog> natif) ---------- */
  function initLightbox() {
    const dialog = qs('#lightbox');
    if (!(dialog instanceof HTMLDialogElement) || typeof dialog.showModal !== 'function') return;

    const image = qs('.lightbox__img', dialog);
    const caption = qs('.lightbox__caption', dialog);
    const closeButton = qs('.lightbox__close', dialog);
    const prevButton = qs('.lightbox__nav--prev', dialog);
    const nextButton = qs('.lightbox__nav--next', dialog);
    if (!image || !caption || !closeButton || !prevButton || !nextButton) return;

    let opener = null;
    let items = [];
    let index = 0;

    const show = () => {
      const item = items[index];
      // Sécurité : on n’affiche que des images servies par le site lui-même.
      const url = new URL(item.src, window.location.href);
      if (url.origin !== window.location.origin) return;
      image.src = url.href;
      image.alt = item.alt;
      caption.textContent = items.length > 1 ? `${item.alt} (${index + 1}/${items.length})` : item.alt;
      prevButton.hidden = nextButton.hidden = items.length < 2;
    };

    const step = (delta) => {
      if (items.length < 2) return;
      index = (index + delta + items.length) % items.length;
      show();
    };

    openLightbox = (list, start, trigger) => {
      if (!list.length) return;
      items = list;
      index = start;
      opener = trigger;
      show();
      dialog.showModal();
    };

    // Délégation : un clic sur l’une des 3 captures l’agrandit.
    document.addEventListener('click', (event) => {
      if (!(event.target instanceof Element)) return;
      const shot = event.target.closest('.shot.is-loaded');
      if (!shot) return;
      const container = shot.closest('.project__shots');
      if (!container) return;
      const own = [
        ...qsa('.shot.is-loaded', container).map((node) => {
          const img = qs('.shot__img', node);
          return { node, src: img.currentSrc || img.src, alt: img.alt };
        }),
        ...(extraShots.get(container) ?? []).map((item) => ({ node: null, ...item })),
      ];
      openLightbox(own, own.findIndex((entry) => entry.node === shot), shot);
    });

    prevButton.addEventListener('click', () => step(-1));
    nextButton.addEventListener('click', () => step(1));
    dialog.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') step(-1);
      else if (event.key === 'ArrowRight') step(1);
    });
    closeButton.addEventListener('click', () => dialog.close());
    // Un clic sur le fond sombre (l’élément <dialog> lui-même) ferme la fenêtre.
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => {
      image.removeAttribute('src');
      items = [];
      if (opener) opener.focus();
    });
  }

  /* ---------- Réseau animé : on fige les paquets si l’utilisateur préfère moins de mouvement ---------- */
  function initTopology() {
    const svg = qs('.topology');
    if (!(svg instanceof SVGSVGElement)) return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => (query.matches ? svg.pauseAnimations() : svg.unpauseAnimations());
    sync();
    query.addEventListener('change', sync);
  }

  /* ---------- Année du pied de page ---------- */
  function initYear() {
    const year = qs('#year');
    if (year) year.textContent = String(new Date().getFullYear());
  }

  const start = () => {
    initMenu();
    initHomeLinks();
    initActiveLink();
    initShots();
    initExtraShots().catch(() => {});
    initMoreButtons();
    initGallery();
    initCertDialogs();
    initFilters();
    initLightbox();
    initYear();
    initTopology();
    initTerminal();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
