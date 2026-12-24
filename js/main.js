/* Layermate LP — Vanilla JS */
(() => {
  "use strict";

  const root = document.documentElement;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- Scroll lock (shared by menu & modal) ---------- */
  let lockCount = 0;
  const lockScroll = () => {
    if (lockCount++ === 0) {
      const sbw = window.innerWidth - root.clientWidth;
      if (sbw > 0) document.body.style.paddingRight = `${sbw}px`;
      root.classList.add("is-locked");
    }
  };
  const unlockScroll = () => {
    if (lockCount > 0 && --lockCount === 0) {
      root.classList.remove("is-locked");
      document.body.style.paddingRight = "";
    }
  };

  /* ---------- Focus trap ---------- */
  const FOCUSABLE = 'a[href], button:not([disabled]), video[controls], [tabindex]:not([tabindex="-1"])';
  const trapFocus = (container, e) => {
    if (e.key !== "Tab") return;
    const items = [...container.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  /* ---------- Fade helpers for dialogs ---------- */
  const FADE_MS = 200;
  const show = (el) => {
    el.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("is-open")));
  };
  const hide = (el, done) => {
    el.classList.remove("is-open");
    const wait = reducedMotion.matches ? 0 : FADE_MS;
    window.setTimeout(() => {
      el.hidden = true;
      if (done) done();
    }, wait);
  };

  /* ---------- Smooth scroll to in-page anchors ---------- */
  const scrollToHash = (hash) => {
    const target = hash === "#top" ? document.body : document.querySelector(hash);
    if (!target) return;
    const top = hash === "#top" ? 0 : target.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top, behavior: reducedMotion.matches ? "auto" : "smooth" });
    // move focus for keyboard / screen reader users without jumping
    if (hash !== "#top") {
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    }
    history.replaceState(null, "", hash);
  };

  document.addEventListener("click", (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link || link.hasAttribute("data-menu-link")) return;
    const hash = link.getAttribute("href");
    if (hash.length < 2) return;
    e.preventDefault();
    scrollToHash(hash);
  });

  /* ---------- SP menu ---------- */
  const menu = document.getElementById("sp-menu");
  const menuOpenBtn = document.querySelector("[data-menu-open]");
  let menuOpen = false;

  const onMenuKey = (e) => {
    if (e.key === "Escape") closeMenu();
    else trapFocus(menu, e);
  };

  const openMenu = () => {
    if (menuOpen) return;
    menuOpen = true;
    show(menu);
    lockScroll();
    menuOpenBtn.setAttribute("aria-expanded", "true");
    menu.querySelector(".sp-menu__header .menu-button").focus();
    document.addEventListener("keydown", onMenuKey);
  };

  const closeMenu = ({ returnFocus = true, then } = {}) => {
    if (!menuOpen) return;
    menuOpen = false;
    document.removeEventListener("keydown", onMenuKey);
    menuOpenBtn.setAttribute("aria-expanded", "false");
    hide(menu, () => {
      unlockScroll();
      if (returnFocus) menuOpenBtn.focus({ preventScroll: true });
      if (then) then();
    });
  };

  if (menu && menuOpenBtn) {
    menuOpenBtn.addEventListener("click", openMenu);
    menu.querySelectorAll("[data-menu-close]").forEach((el) => el.addEventListener("click", () => closeMenu()));
    menu.querySelectorAll("[data-menu-link]").forEach((link) => {
      link.addEventListener("click", (e) => {
        e.preventDefault();
        const hash = link.getAttribute("href");
        closeMenu({ returnFocus: false, then: () => scrollToHash(hash) });
      });
    });
    // close if the viewport grows to tablet/PC while the menu is open
    window.matchMedia("(min-width: 768px)").addEventListener("change", (mq) => {
      if (mq.matches) closeMenu({ returnFocus: false });
    });
  }

  /* ---------- Feature tabs (PC) ---------- */
  document.querySelectorAll("[data-tabs]").forEach((wrap) => {
    const tabs = [...wrap.querySelectorAll('[role="tab"]')];
    const select = (tab, focus) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.classList.toggle("is-active", on);
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(t.getAttribute("aria-controls"));
        panel.hidden = !on;
        panel.classList.toggle("is-active", on);
      });
      if (focus) tab.focus();
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener("click", () => select(tab, false));
      tab.addEventListener("keydown", (e) => {
        let next = null;
        if (e.key === "ArrowDown" || e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
        else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
        else if (e.key === "Home") next = tabs[0];
        else if (e.key === "End") next = tabs[tabs.length - 1];
        if (next) {
          e.preventDefault();
          select(next, true);
        }
      });
    });
  });

  /* ---------- FAQ accordion (multiple open allowed) ---------- */
  document.querySelectorAll("[data-accordion] .faq__button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = btn.closest(".faq__item");
      const open = btn.getAttribute("aria-expanded") !== "true";
      btn.setAttribute("aria-expanded", String(open));
      item.classList.toggle("is-open", open);
    });
  });

  /* ---------- Template carousel (SP) ---------- */
  document.querySelectorAll("[data-carousel]").forEach((carousel) => {
    const track = carousel.querySelector("[data-carousel-track]");
    const cards = [...track.children];
    const dots = [...carousel.querySelectorAll("[data-carousel-dot]")];
    const isCarousel = () => getComputedStyle(track).overflowX === "auto";

    const cardLeft = (i) => cards[i].offsetLeft - cards[0].offsetLeft;

    const currentIndex = () => {
      const max = track.scrollWidth - track.clientWidth;
      if (track.scrollLeft >= max - 2) return cards.length - 1;
      let best = 0;
      let dist = Infinity;
      cards.forEach((_, i) => {
        const d = Math.abs(cardLeft(i) - track.scrollLeft);
        if (d < dist) {
          dist = d;
          best = i;
        }
      });
      return best;
    };

    const setActive = (idx) => {
      dots.forEach((d, i) => {
        const on = i === idx;
        d.classList.toggle("is-active", on);
        if (on) d.setAttribute("aria-current", "true");
        else d.removeAttribute("aria-current");
      });
    };

    // While a dot-triggered scroll is running, keep the clicked dot active
    let target = null;
    let settleTimer = 0;
    const release = () => {
      target = null;
      setActive(currentIndex());
    };
    track.addEventListener("scroll", () => {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => (target === null ? setActive(currentIndex()) : release()), 120);
      if (target === null) setActive(currentIndex());
    }, { passive: true });
    track.addEventListener("scrollend", () => {
      if (target !== null) release();
    });

    const goTo = (i) => {
      const max = track.scrollWidth - track.clientWidth;
      const left = Math.min(cardLeft(i), max);
      setActive(i);
      if (Math.abs(track.scrollLeft - left) < 1) return;
      target = i;
      track.scrollTo({ left, behavior: reducedMotion.matches ? "auto" : "smooth" });
    };
    dots.forEach((dot, i) => dot.addEventListener("click", () => goTo(i)));

    // Mouse drag (touch uses native scrolling)
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startLeft = 0;
    track.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || !isCarousel()) return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      startLeft = track.scrollLeft;
    });
    window.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 4) {
        moved = true;
        track.classList.add("is-dragging");
      }
      if (moved) track.scrollLeft = startLeft - dx;
    });
    window.addEventListener("pointerup", () => {
      if (!dragging) return;
      dragging = false;
      if (!moved) return;
      track.classList.remove("is-dragging");
      // snap to the nearest card after a drag
      const dir = track.scrollLeft - startLeft;
      let idx = currentIndex();
      const base = cards.findIndex((_, i) => cardLeft(i) >= startLeft - 2);
      if (Math.abs(dir) > 40 && idx === base) idx = Math.max(0, Math.min(cards.length - 1, base + Math.sign(dir)));
      goTo(idx);
    });
    track.addEventListener("dragstart", (e) => e.preventDefault());
  });

  /* ---------- Demo video modal ---------- */
  const modal = document.getElementById("video-modal");
  if (modal) {
    const video = modal.querySelector("video");
    const closeBtn = modal.querySelector(".video-modal__close");
    let opener = null;

    const resetVideo = () => {
      video.pause();
      try { video.currentTime = 0; } catch (_) { /* not loaded yet */ }
      if (document.fullscreenElement === video && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    };

    const onModalKey = (e) => {
      if (e.key === "Escape") {
        // Esc while in fullscreen only exits fullscreen (browser default)
        if (document.fullscreenElement) return;
        closeModal();
      } else trapFocus(modal, e);
    };

    const openModal = (trigger) => {
      opener = trigger;
      video.muted = true;
      if (video.preload === "none") video.preload = "metadata";
      show(modal);
      lockScroll();
      closeBtn.focus();
      document.addEventListener("keydown", onModalKey);
    };

    const closeModal = () => {
      if (modal.hidden) return;
      document.removeEventListener("keydown", onModalKey);
      resetVideo();
      hide(modal, () => {
        resetVideo();
        unlockScroll();
        if (opener) opener.focus({ preventScroll: true });
      });
    };

    document.querySelectorAll("[data-video-open]").forEach((btn) => btn.addEventListener("click", () => openModal(btn)));
    modal.querySelectorAll("[data-video-close]").forEach((el) => el.addEventListener("click", closeModal));
    // keep the video muted as specified
    video.addEventListener("volumechange", () => {
      if (!video.muted) video.muted = true;
    });
  }

  /* ---------- Back to top ---------- */
  const toTop = document.querySelector("[data-back-to-top]");
  if (toTop) {
    const hero = document.querySelector(".hero");
    const INTERACTIVE = 'a[href], button, [role="tab"], video, [data-carousel-track]';

    // Visible once the first view (header + hero) has been scrolled past
    const threshold = () => (hero ? hero.offsetTop + hero.offsetHeight * 0.6 : window.innerHeight);

    // If the button sits over another control, step aside so it never blocks a CTA
    const overlapsControl = () => {
      const r = toTop.getBoundingClientRect();
      const pts = [
        [r.left + 2, r.top + 2], [r.right - 2, r.top + 2],
        [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2],
        [r.left + r.width / 2, r.top + r.height / 2],
      ];
      toTop.style.pointerEvents = "none";
      const hit = pts.some(([x, y]) => {
        const el = document.elementFromPoint(x, y);
        return el && el !== toTop && el.closest(INTERACTIVE);
      });
      toTop.style.pointerEvents = "";
      return hit;
    };

    let ticking = false;
    const update = () => {
      ticking = false;
      const show = window.scrollY > threshold();
      toTop.classList.toggle("is-visible", show);
      const keepForFocus = document.activeElement === toTop;
      toTop.classList.toggle("is-yielding", show && !keepForFocus && overlapsControl());
    };
    const requestUpdate = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
    // FAQ answers open/close change what lies under the button
    document.addEventListener("transitionend", requestUpdate);
    update();

    // Figma: Scroll animate, ease-out, 0.4s (lengthened a little for very long pages)
    const easeOut = (t) => 1 - Math.pow(1 - t, 3);
    const scrollToTop = () => {
      const start = window.scrollY;
      if (reducedMotion.matches || start === 0) {
        window.scrollTo(0, 0);
        return Promise.resolve();
      }
      const duration = Math.min(700, Math.max(400, start / 20));
      const t0 = performance.now();
      root.style.scrollBehavior = "auto";
      return new Promise((resolve) => {
        const step = (now) => {
          const p = Math.min(1, (now - t0) / duration);
          window.scrollTo(0, Math.round(start * (1 - easeOut(p))));
          if (p < 1) requestAnimationFrame(step);
          else {
            root.style.scrollBehavior = "";
            resolve();
          }
        };
        requestAnimationFrame(step);
      });
    };

    toTop.addEventListener("click", () => {
      scrollToTop().then(() => {
        // move keyboard focus back to the start of the page without jumping
        const brand = document.querySelector(".header .brand");
        if (brand) brand.focus({ preventScroll: true });
        history.replaceState(null, "", location.pathname + location.search);
      });
    });
  }
})();
