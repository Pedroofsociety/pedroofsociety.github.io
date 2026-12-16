/* ==========================================================================
   PEDRO — interactions.js
   Navegação, relógio, revelações, letras do hero, inclinação dos cartões,
   abas de código, bichos de estimação e sliders acessíveis.
   ========================================================================== */

(function () {
  "use strict";

  var CONFIG = window.PEDRO_CONFIG || {};
  var MOTION = CONFIG.motion || {};

  var initialized = false;
  var reduceQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var fineQuery = window.matchMedia ? window.matchMedia("(hover: hover) and (pointer: fine)") : { matches: false };

  function prefersReduced() {
    return !!(reduceQuery && reduceQuery.matches);
  }

  function isFinePointer() {
    return !!(fineQuery && fineQuery.matches);
  }

  function isHoverPointer(event) {
    if (!isFinePointer() || prefersReduced()) return false;
    if (event && event.pointerType && event.pointerType !== "mouse" && event.pointerType !== "pen") return false;
    return true;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function smoothstep(value) {
    var t = clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function pad2(value) {
    return value < 10 ? "0" + value : String(value);
  }

  function motionValue(key, fallback) {
    return typeof MOTION[key] === "number" ? MOTION[key] : fallback;
  }

  /* ========================================================================
     Slider genérico (ponteiro + captura)
     ======================================================================== */

  function bindSlider(el, handlers) {
    if (!el || el.__pedroSliderBound) return;
    el.__pedroSliderBound = true;
    handlers = handlers || {};

    var activeId = null;
    var rect = null;

    function ratioFromEvent(event) {
      if (!rect || !rect.width) return 0;
      return clamp((event.clientX - rect.left) / rect.width, 0, 1);
    }

    function release(pointerId) {
      try { el.releasePointerCapture(pointerId); } catch (err) { /* ignora */ }
    }

    el.addEventListener("pointerdown", function (event) {
      if (activeId !== null) return;
      if (typeof event.button === "number" && event.button !== 0) return;
      if (el.getAttribute("aria-disabled") === "true") return;

      activeId = event.pointerId;
      rect = el.getBoundingClientRect();
      el.classList.add("is-dragging");

      try { el.focus({ preventScroll: true }); } catch (err) { try { el.focus(); } catch (err2) {} }
      try { el.setPointerCapture(event.pointerId); } catch (err) { /* ignora */ }

      if (handlers.onStart) handlers.onStart(ratioFromEvent(event), event);
      event.preventDefault();
    });

    el.addEventListener("pointermove", function (event) {
      if (event.pointerId !== activeId) return;
      if (handlers.onMove) handlers.onMove(ratioFromEvent(event), event);
    });

    el.addEventListener("pointerup", function (event) {
      if (event.pointerId !== activeId) return;
      var ratio = ratioFromEvent(event);
      var id = activeId;
      activeId = null;
      el.classList.remove("is-dragging");
      release(id);
      if (handlers.onEnd) handlers.onEnd(ratio, event);
    });

    el.addEventListener("pointercancel", function (event) {
      if (event.pointerId !== activeId) return;
      var ratio = ratioFromEvent(event);
      var id = activeId;
      activeId = null;
      el.classList.remove("is-dragging");
      release(id);
      if (handlers.onCancel) handlers.onCancel(ratio, event);
      else if (handlers.onEnd) handlers.onEnd(ratio, event);
    });

    el.addEventListener("lostpointercapture", function (event) {
      if (event.pointerId !== activeId) return;
      activeId = null;
      el.classList.remove("is-dragging");
      if (handlers.onCancel) handlers.onCancel(0, event);
      else if (handlers.onEnd) handlers.onEnd(0, event);
    });

    el.addEventListener("keydown", function (event) {
      if (el.getAttribute("aria-disabled") === "true") return;
      if (handlers.onKeyDown) handlers.onKeyDown(event);
    });
  }

  /* ========================================================================
     Inicialização
     ======================================================================== */

  function init() {
    if (initialized) return;
    initialized = true;

    var docEl = document.documentElement;
    var announcer = $("#announcer");
    var lastPointer = { x: -1000, y: -1000, has: false };
    var resetCallbacks = [];

    function announce(message) {
      if (!announcer) return;
      announcer.textContent = "";
      window.setTimeout(function () { announcer.textContent = message; }, 30);
    }

    /* ----------------------------------------------------------------------
       Relógio local
       ---------------------------------------------------------------------- */

    var localClock = $("#local-clock");
    var menuClock = $("#menu-clock");

    function updateClock() {
      var now = new Date();
      var hours = pad2(now.getHours());
      var minutes = pad2(now.getMinutes());
      var text = hours + ":" + minutes;
      if (localClock) {
        localClock.textContent = text;
        localClock.setAttribute("datetime", text);
      }
      if (menuClock) menuClock.textContent = text;
    }

    updateClock();
    window.setInterval(updateClock, 1000);

    /* ----------------------------------------------------------------------
       Navegação: indicador deslizante + seção ativa
       ---------------------------------------------------------------------- */

    var navLinks = $$(".menubar__links a[data-nav]");
    var navIndicator = $("#nav-indicator");
    var navContainer = $("#menubar-links");
    var navActiveLink = null;
    var navHoverLink = null;
    var navLockUntil = 0;
    var navLockTimer = null;
    var watchedSections = ["sobre", "gostos", "trilha"].map(function (id) { return document.getElementById(id); }).filter(Boolean);

    function moveIndicator(link, preview) {
      if (!navIndicator) return;
      if (!link || !link.offsetWidth) {
        navIndicator.style.opacity = "0";
        return;
      }
      navIndicator.style.width = link.offsetWidth + "px";
      navIndicator.style.transform = "translate3d(" + link.offsetLeft + "px, 0, 0)";
      navIndicator.style.opacity = preview ? "0.55" : "1";
      navIndicator.classList.toggle("is-preview", !!preview);
    }

    function applyActiveNav(link) {
      navActiveLink = link || null;
      navLinks.forEach(function (item) {
        var active = item === navActiveLink;
        item.classList.toggle("is-active", active);
        if (active) item.setAttribute("aria-current", "location");
        else item.removeAttribute("aria-current");
      });
      moveIndicator(navHoverLink || navActiveLink, !!navHoverLink && navHoverLink !== navActiveLink);
    }

    function updateActiveNav() {
      if (window.performance && performance.now() < navLockUntil) return;

      var threshold = window.innerHeight * 0.48;
      var activeId = null;

      for (var i = 0; i < watchedSections.length; i++) {
        var rect = watchedSections[i].getBoundingClientRect();
        if (rect.top <= threshold) activeId = watchedSections[i].id;
        else break;
      }

      var nextLink = null;
      if (activeId) {
        for (var j = 0; j < navLinks.length; j++) {
          if (navLinks[j].getAttribute("data-nav") === activeId) { nextLink = navLinks[j]; break; }
        }
      }

      if (nextLink !== navActiveLink) applyActiveNav(nextLink);
      else moveIndicator(navHoverLink || navActiveLink, !!navHoverLink && navHoverLink !== navActiveLink);
    }

    navLinks.forEach(function (link) {
      link.addEventListener("mouseenter", function () {
        if (!isFinePointer()) return;
        navHoverLink = link;
        moveIndicator(link, link !== navActiveLink);
      });

      link.addEventListener("focus", function () {
        navHoverLink = link;
        moveIndicator(link, link !== navActiveLink);
      });

      link.addEventListener("blur", function () {
        if (navHoverLink === link) navHoverLink = null;
      });

      link.addEventListener("click", function () {
        var nav = link.getAttribute("data-nav");
        navLockUntil = (window.performance && performance.now ? performance.now() : Date.now()) + 800;
        navHoverLink = null;
        applyActiveNav(link);
        window.clearTimeout(navLockTimer);
        navLockTimer = window.setTimeout(function () {
          navLockUntil = 0;
          updateActiveNav();
        }, 820);
        if (nav) announce("Seção " + link.textContent.trim() + ".");
      });
    });

    if (navContainer) {
      navContainer.addEventListener("mouseleave", function () {
        navHoverLink = null;
        applyActiveNav(navActiveLink);
      });
    }

    /* ----------------------------------------------------------------------
       Barra de progresso, paralaxe do disco e seção ativa
       ---------------------------------------------------------------------- */

    var progressBar = $("#scroll-progress-bar");
    var hero = $(".hero");
    var scrollScheduled = false;

    function updateScrollUI() {
      scrollScheduled = false;
      var doc = document.documentElement;
      var y = window.pageYOffset || doc.scrollTop || 0;
      var max = Math.max(1, doc.scrollHeight - window.innerHeight);
      var progress = clamp(y / max, 0, 1);

      if (progressBar) progressBar.style.transform = "scaleX(" + progress.toFixed(4) + ")";
      document.body.classList.toggle("is-scrolled", y > 24);

      if (hero && !prefersReduced()) {
        hero.style.setProperty("--sy", String(clamp(y, 0, window.innerHeight * 1.25)));
      }

      updateActiveNav();
    }

    function requestScrollUI() {
      if (scrollScheduled) return;
      scrollScheduled = true;
      window.requestAnimationFrame(updateScrollUI);
    }

    window.addEventListener("scroll", requestScrollUI, { passive: true });

    function handleResize() {
      requestScrollUI();
      updateActiveNav();
    }

    window.addEventListener("resize", handleResize, { passive: true });
    window.addEventListener("load", function () { requestScrollUI(); updateActiveNav(); });
    if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === "function") {
      document.fonts.ready.then(function () { updateActiveNav(); });
    }

    /* ----------------------------------------------------------------------
       Rolagem suave pela roda do mouse
       Intercepta o wheel e interpola a posição real da página com lerp via
       requestAnimationFrame, acumulando o alvo — rolagem "amanteigada" sem
       trocar o scroll nativo por transformações: âncoras, teclado e os
       observadores continuam enxergando o scrollTop de verdade. Não atua em
       telas de toque, com prefers-reduced-motion, com o gate aberto nem com
       o menu mobile aberto; rolagem por teclado/âncora cancela a animação.
       ---------------------------------------------------------------------- */
    function initSmoothWheel() {
      if (MOTION.smoothWheel === false) return;
      if (!isFinePointer() || prefersReduced()) return;

      var cfgLerp = typeof MOTION.wheelLerp === "number" ? MOTION.wheelLerp : 0.16;
      var lerp = clamp(cfgLerp, 0.05, 0.5);
      var target = window.scrollY;
      var raf = null;

      function maxScroll() {
        return Math.max(0, docEl.scrollHeight - window.innerHeight);
      }

      function restoreBehavior() {
        docEl.style.scrollBehavior = "";
      }

      function stop() {
        if (raf != null) window.cancelAnimationFrame(raf);
        raf = null;
        restoreBehavior();
        target = window.scrollY;
      }

      function step() {
        raf = null;
        var diff = target - window.scrollY;
        if (Math.abs(diff) < 0.5) {
          window.scrollTo(0, target);
          restoreBehavior();
          return;
        }
        window.scrollTo(0, window.scrollY + diff * lerp);
        raf = window.requestAnimationFrame(step);
      }

      function kick() {
        // Durante a animação o scrollTo precisa ser imediato: sem isso, o
        // scroll-behavior: smooth do CSS briga com a interpolação.
        docEl.style.scrollBehavior = "auto";
        if (raf == null) raf = window.requestAnimationFrame(step);
      }

      window.addEventListener("wheel", function (event) {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
        if (docEl.classList.contains("gate-open")) return;
        if (document.querySelector(".menu-dialog[open]")) return;
        var t = event.target;
        if (t && typeof t.closest === "function" && t.closest(".menu-dialog, textarea, input, select, [data-scrollable]")) return;

        event.preventDefault();
        var d = event.deltaY;
        if (event.deltaMode === 1) d *= 33;
        else if (event.deltaMode === 2) d *= window.innerHeight;
        d = clamp(d, -1600, 1600);
        target = clamp((raf != null ? target : window.scrollY) + d, 0, maxScroll());
        kick();
      }, { passive: false });

      window.addEventListener("keydown", function (event) {
        if (raf == null) return;
        if (["PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown", " "].indexOf(event.key) >= 0) stop();
      });
      document.addEventListener("click", function (event) {
        if (raf == null) return;
        var link = event.target && typeof event.target.closest === "function" ? event.target.closest('a[href^="#"]') : null;
        if (link) stop();
      }, true);
      window.addEventListener("resize", function () {
        if (raf == null) target = window.scrollY;
        else target = clamp(target, 0, maxScroll());
      }, { passive: true });
    }

    initSmoothWheel();

    /* ----------------------------------------------------------------------
       Menu mobile (<dialog>)
       ---------------------------------------------------------------------- */

    var menuDialog = $("#mobile-menu");
    var menuOpenBtn = $("#menu-open");
    var menuCloseBtn = $("#menu-close");

    function openMenu() {
      if (!menuDialog || menuDialog.open) return;
      if (typeof menuDialog.showModal === "function") menuDialog.showModal();
      else menuDialog.setAttribute("open", "");
      if (menuOpenBtn) menuOpenBtn.setAttribute("aria-expanded", "true");
      document.body.classList.add("menu-open");
    }

    function closeMenu(restoreFocus) {
      if (!menuDialog || !menuDialog.open) {
        if (menuOpenBtn) menuOpenBtn.setAttribute("aria-expanded", "false");
        document.body.classList.remove("menu-open");
        return;
      }

      if (typeof menuDialog.close === "function") menuDialog.close();
      else {
        menuDialog.removeAttribute("open");
        handleMenuClosed();
      }

      if (restoreFocus && menuOpenBtn) {
        try { menuOpenBtn.focus({ preventScroll: true }); } catch (err) { menuOpenBtn.focus(); }
      }
    }

    function handleMenuClosed() {
      if (menuOpenBtn) menuOpenBtn.setAttribute("aria-expanded", "false");
      document.body.classList.remove("menu-open");
    }

    if (menuDialog) {
      if (menuOpenBtn) menuOpenBtn.addEventListener("click", openMenu);
      if (menuCloseBtn) menuCloseBtn.addEventListener("click", function () { closeMenu(true); });

      menuDialog.addEventListener("cancel", function (event) {
        event.preventDefault();
        closeMenu(true);
      });

      menuDialog.addEventListener("close", handleMenuClosed);

      menuDialog.addEventListener("click", function (event) {
        if (event.target !== menuDialog) return;
        var rect = menuDialog.getBoundingClientRect();
        var outside = event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
        if (outside) closeMenu(true);
      });

      $$("[data-menu-link]", menuDialog).forEach(function (link) {
        link.addEventListener("click", function () { closeMenu(false); });
      });

      window.addEventListener("resize", function () {
        if (menuDialog.open && window.innerWidth > 760) closeMenu(false);
      }, { passive: true });
    }

    /* ----------------------------------------------------------------------
       Revelação ao rolar
       ---------------------------------------------------------------------- */

    var revealEls = $$("[data-reveal]");

    function revealAll() {
      revealEls.forEach(function (el) { el.classList.add("is-visible"); });
    }

    if (!("IntersectionObserver" in window) || prefersReduced()) {
      revealAll();
    } else {
      var revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          revealObserver.unobserve(entry.target);
        });
      }, { rootMargin: "0px 0px -6% 0px", threshold: 0.1 });

      revealEls.forEach(function (el) { revealObserver.observe(el); });
    }

    if (reduceQuery && typeof reduceQuery.addEventListener === "function") {
      reduceQuery.addEventListener("change", function () {
        if (prefersReduced()) revealAll();
      });
    }

    /* ----------------------------------------------------------------------
       Brilho que segue o ponteiro + olhos dos bichos
       ---------------------------------------------------------------------- */

    var pointerGlow = $("#pointer-glow");
    var glowRaf = null;

    var pets = $("#pets");
    var petEyes = pets ? $$(".eye", pets) : [];
    var eyesRaf = null;
    var petLookRange = motionValue("petLookRange", 3.2);

    function resetEyes() {
      petEyes.forEach(function (eye) {
        eye.style.setProperty("--ex", "0px");
        eye.style.setProperty("--ey", "0px");
      });
    }

    function updateEyes() {
      eyesRaf = null;
      if (!pets || !petEyes.length || !lastPointer.has || prefersReduced() || !isFinePointer()) return;
      var cardRect = pets.getBoundingClientRect();
      if (cardRect.bottom < -120 || cardRect.top > window.innerHeight + 120) {
        resetEyes();
        return;
      }
      for (var i = 0; i < petEyes.length; i++) {
        var eye = petEyes[i];
        var r = eye.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        var dx = lastPointer.x - (r.left + r.width / 2);
        var dy = lastPointer.y - (r.top + r.height / 2);
        var len = Math.sqrt(dx * dx + dy * dy);
        if (len < 0.001) {
          eye.style.setProperty("--ex", "0px");
          eye.style.setProperty("--ey", "0px");
          continue;
        }
        var strength = Math.min(1, len / 70);
        eye.style.setProperty("--ex", (dx / len * petLookRange * strength).toFixed(2) + "px");
        eye.style.setProperty("--ey", (dy / len * petLookRange * 0.82 * strength).toFixed(2) + "px");
      }
    }

    function requestEyesUpdate() {
      if (eyesRaf != null || !pets) return;
      eyesRaf = window.requestAnimationFrame(updateEyes);
    }

    function handleGlobalPointerMove(event) {
      if (event.pointerType && event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      lastPointer.x = event.clientX;
      lastPointer.y = event.clientY;
      lastPointer.has = true;

      if (prefersReduced() || !isFinePointer()) return;

      if (pointerGlow) {
        pointerGlow.classList.add("is-active");
        if (glowRaf == null) {
          glowRaf = window.requestAnimationFrame(function () {
            glowRaf = null;
            pointerGlow.style.transform = "translate3d(" + lastPointer.x + "px, " + lastPointer.y + "px, 0)";
          });
        }
      }

      requestEyesUpdate();
    }

    window.addEventListener("pointermove", handleGlobalPointerMove, { passive: true });

    /* ----------------------------------------------------------------------
       Hero: proximidade das letras + paralaxe do disco
       ---------------------------------------------------------------------- */

    var heroInner = $(".hero__inner");
    var heroLetters = $$(".hero__title .letter__inner").map(function (el) {
      return { el: el, x: 0, y: 0, r: 0, tx: 0, ty: 0, tr: 0 };
    });
    var heroRaf = null;
    var heroMaxShift = motionValue("tiltMaxPx", 12);
    var heroLift = motionValue("tiltLiftPx", 7);
    var heroRotate = motionValue("tiltRotateDeg", 1.5);
    var heroRadius = motionValue("heroTiltRadius", 250);

    function applyHeroLetter(state) {
      state.el.style.transform = "translate3d(" + state.x.toFixed(2) + "px, " + state.y.toFixed(2) + "px, 0) rotate(" + state.r.toFixed(3) + "deg)";
    }

    function heroStep() {
      heroRaf = null;
      var moving = false;

      for (var i = 0; i < heroLetters.length; i++) {
        var s = heroLetters[i];
        s.x += (s.tx - s.x) * 0.16;
        s.y += (s.ty - s.y) * 0.16;
        s.r += (s.tr - s.r) * 0.16;

        if (Math.abs(s.tx - s.x) < 0.02 && Math.abs(s.ty - s.y) < 0.02 && Math.abs(s.tr - s.r) < 0.003) {
          s.x = s.tx;
          s.y = s.ty;
          s.r = s.tr;
        } else {
          moving = true;
        }

        applyHeroLetter(s);
      }

      if (moving) heroRaf = window.requestAnimationFrame(heroStep);
    }

    function requestHeroStep() {
      if (heroRaf == null) heroRaf = window.requestAnimationFrame(heroStep);
    }

    function resetHeroMotion() {
      if (!hero) return;
      hero.style.setProperty("--px", "0");
      hero.style.setProperty("--py", "0");
      heroLetters.forEach(function (s) {
        s.tx = 0; s.ty = 0; s.tr = 0;
      });
      requestHeroStep();
    }

    if (hero && heroLetters.length) {
      hero.addEventListener("pointermove", function (event) {
        if (!isHoverPointer(event)) return;

        var heroRect = hero.getBoundingClientRect();
        var nx = clamp((event.clientX - heroRect.left) / Math.max(1, heroRect.width) - 0.5, -0.5, 0.5);
        var ny = clamp((event.clientY - heroRect.top) / Math.max(1, heroRect.height) - 0.5, -0.5, 0.5);
        hero.style.setProperty("--px", nx.toFixed(3));
        hero.style.setProperty("--py", ny.toFixed(3));

        for (var i = 0; i < heroLetters.length; i++) {
          var s = heroLetters[i];
          var r = s.el.getBoundingClientRect();
          var cx = r.left + r.width / 2;
          var cy = r.top + r.height / 2;
          var dx = event.clientX - cx;
          var dy = event.clientY - cy;
          var dist = Math.sqrt(dx * dx + dy * dy);
          var proximity = clamp(1 - dist / heroRadius, 0, 1);
          var influence = smoothstep(proximity);

          s.tx = clamp(dx / 26, -heroMaxShift, heroMaxShift) * influence;
          s.ty = (clamp(dy / 30, -heroLift, heroLift) - 2.5) * influence;
          s.tr = clamp(dx / 150, -heroRotate, heroRotate) * influence;
        }

        requestHeroStep();
      }, { passive: true });

      hero.addEventListener("pointerleave", resetHeroMotion);
      resetCallbacks.push(resetHeroMotion);
    }

    if (heroInner) {
      heroInner.addEventListener("pointerleave", function () {
        if (!hero) return;
        hero.style.setProperty("--px", "0");
        hero.style.setProperty("--py", "0");
      });
    }

    /* ----------------------------------------------------------------------
       Inclinação 3D dos cartões
       ---------------------------------------------------------------------- */

    var tiltCards = $$(".card.tilt");

    tiltCards.forEach(function (card) {
      var maxTilt = parseFloat(card.style.getPropertyValue("--tilt")) || 2.2;
      var lerp = motionValue("cardTiltLerp", 0.09);
      var active = false;
      var raf = null;
      var state = { x: 0, y: 0, nx: 0, ny: 0, mx: 50, my: 40, tx: 0, ty: 0, tnx: 0, tny: 0, tmx: 50, tmy: 40 };

      function applyTilt() {
        card.style.setProperty("--tilt-rx", (-state.y * maxTilt).toFixed(3) + "deg");
        card.style.setProperty("--tilt-ry", (state.x * maxTilt).toFixed(3) + "deg");
        card.style.setProperty("--px", state.nx.toFixed(3));
        card.style.setProperty("--py", state.ny.toFixed(3));
        card.style.setProperty("--mx", state.mx.toFixed(1) + "%");
        card.style.setProperty("--my", state.my.toFixed(1) + "%");
      }

      function tiltStep() {
        raf = null;
        state.x += (state.tx - state.x) * lerp;
        state.y += (state.ty - state.y) * lerp;
        state.nx += (state.tnx - state.nx) * lerp;
        state.ny += (state.tny - state.ny) * lerp;
        state.mx += (state.tmx - state.mx) * lerp;
        state.my += (state.tmy - state.my) * lerp;

        var moving = Math.abs(state.tx - state.x) > 0.002 || Math.abs(state.ty - state.y) > 0.002 ||
          Math.abs(state.tnx - state.nx) > 0.002 || Math.abs(state.tny - state.ny) > 0.002 ||
          Math.abs(state.tmx - state.mx) > 0.08 || Math.abs(state.tmy - state.my) > 0.08;

        if (!moving) {
          state.x = state.tx; state.y = state.ty;
          state.nx = state.tnx; state.ny = state.tny;
          state.mx = state.tmx; state.my = state.tmy;
        }

        applyTilt();

        if (moving) {
          raf = window.requestAnimationFrame(tiltStep);
        } else if (!active) {
          card.classList.remove("is-tilting");
        }
      }

      function requestTiltStep() {
        if (raf == null) raf = window.requestAnimationFrame(tiltStep);
      }

      function resetTilt() {
        if (!active && state.tx === 0 && state.ty === 0) return;
        active = false;
        state.tx = 0; state.ty = 0; state.tnx = 0; state.tny = 0;
        state.tmx = 50; state.tmy = 40;
        requestTiltStep();
      }

      card.addEventListener("pointerenter", function (event) {
        if (!isHoverPointer(event)) return;
        active = true;
        card.classList.add("is-tilting");
      });

      card.addEventListener("pointermove", function (event) {
        if (!active || !isHoverPointer(event)) return;
        var rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        var px = clamp((event.clientX - rect.left) / rect.width, 0, 1);
        var py = clamp((event.clientY - rect.top) / rect.height, 0, 1);

        state.tx = px * 2 - 1;
        state.ty = py * 2 - 1;
        state.tnx = state.tx;
        state.tny = state.ty;
        state.tmx = px * 100;
        state.tmy = py * 100;
        requestTiltStep();
      }, { passive: true });

      card.addEventListener("pointerleave", resetTilt);
      resetCallbacks.push(resetTilt);
    });

    /* ----------------------------------------------------------------------
       Abas de linguagens (padrão ARIA, ativação automática)
       ---------------------------------------------------------------------- */

    var tabsRoot = $("#lang-tabs");

    if (tabsRoot) {
      var tabButtons = $$('[role="tab"]', tabsRoot);
      var tabsThumb = $("#tabs-thumb");
      var editorFile = $("#editor-file");
      var editorBadge = $("#editor-badge");
      var editorBody = $(".editor__body");
      var activeTab = null;

      function positionThumb(button) {
        if (!tabsThumb || !button) return;
        tabsRoot.classList.add("is-ready");
        tabsThumb.style.width = button.offsetWidth + "px";
        tabsThumb.style.transform = "translate3d(" + button.offsetLeft + "px, 0, 0)";
      }

      function activateTab(button, focus, shouldAnnounce) {
        if (!button || button === activeTab) {
          if (button) positionThumb(button);
          if (focus) button.focus();
          return;
        }

        activeTab = button;

        tabButtons.forEach(function (tab) {
          var selected = tab === button;
          tab.setAttribute("aria-selected", selected ? "true" : "false");
          tab.setAttribute("tabindex", selected ? "0" : "-1");

          var panel = document.getElementById(tab.getAttribute("aria-controls"));
          if (!panel) return;

          if (selected) {
            panel.hidden = false;
            panel.classList.remove("is-entering");
            // Reinicia a pequena animação de entrada do código.
            void panel.offsetWidth;
            panel.classList.add("is-entering");
          } else {
            panel.hidden = true;
            panel.classList.remove("is-entering");
          }
        });

        var lang = button.getAttribute("data-lang") || "";
        var fileName = button.getAttribute("data-file") || "";
        var label = button.textContent.replace("✦", "").trim();

        if (editorFile) editorFile.textContent = fileName;
        if (editorBadge) editorBadge.textContent = button.getAttribute("data-primary") === "true" ? "principal" : "também uso";
        if (editorBody) editorBody.scrollLeft = 0;

        positionThumb(button);
        if (focus) button.focus();
        if (shouldAnnounce && lang) announce("Exemplo em " + label + ".");
      }

      tabButtons.forEach(function (button) {
        button.addEventListener("click", function () { activateTab(button, false, true); });

        button.addEventListener("keydown", function (event) {
          var index = tabButtons.indexOf(button);
          var nextIndex = index;
          var key = event.key;

          if (key === "ArrowRight" || key === "ArrowDown") nextIndex = (index + 1) % tabButtons.length;
          else if (key === "ArrowLeft" || key === "ArrowUp") nextIndex = (index - 1 + tabButtons.length) % tabButtons.length;
          else if (key === "Home") nextIndex = 0;
          else if (key === "End") nextIndex = tabButtons.length - 1;
          else return;

          event.preventDefault();
          activateTab(tabButtons[nextIndex], true, true);
        });
      });

      var initialTab = tabButtons.filter(function (tab) { return tab.getAttribute("aria-selected") === "true"; })[0] || tabButtons[0];
      if (initialTab) {
        // Garante que só o painel inicial fique visível.
        tabButtons.forEach(function (tab) {
          var panel = document.getElementById(tab.getAttribute("aria-controls"));
          if (panel) {
            var selected = tab === initialTab;
            panel.hidden = !selected;
            if (selected) panel.classList.add("is-entering");
          }
        });
        activeTab = null;
        activateTab(initialTab, false, false);
        window.requestAnimationFrame(function () { positionThumb(initialTab); });
      }

      if ("ResizeObserver" in window) {
        var tabsObserver = new ResizeObserver(function () { if (activeTab) positionThumb(activeTab); });
        tabsObserver.observe(tabsRoot);
      }
      window.addEventListener("resize", function () { if (activeTab) positionThumb(activeTab); }, { passive: true });
      if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === "function") {
        document.fonts.ready.then(function () { if (activeTab) positionThumb(activeTab); });
      }
    }

    /* ----------------------------------------------------------------------
       Bichos: carinho, corações e balanço do rabo
       ---------------------------------------------------------------------- */

    if (pets) {
      var heartsLayer = $("#pets-hearts");
      var petTimer = null;

      var spawnHearts = function () {
        if (!heartsLayer || prefersReduced()) return;
        var width = heartsLayer.clientWidth || 320;
        var maxOffset = Math.min(92, width * 0.24);
        var count = 7;

        for (var i = 0; i < count; i++) {
          var heart = document.createElement("span");
          heart.className = "heart";
          heart.textContent = "♥";
          heart.setAttribute("aria-hidden", "true");

          var startX = (Math.random() * 2 - 1) * maxOffset * 0.6;
          var driftX = (Math.random() * 2 - 1) * maxOffset;
          heart.style.setProperty("--x", startX.toFixed(0));
          heart.style.setProperty("--dx", driftX.toFixed(0) + "px");
          heart.style.setProperty("--r", ((Math.random() * 2 - 1) * 20).toFixed(0) + "deg");
          heart.style.setProperty("--s", (11 + Math.random() * 8).toFixed(0));
          heart.style.setProperty("--k", (0.9 + Math.random() * 0.4).toFixed(2));
          heart.style.setProperty("--d", (Math.random() * 0.16).toFixed(2) + "s");

          heartsLayer.appendChild(heart);
          (function (node) {
            window.setTimeout(function () {
              if (node.parentNode) node.parentNode.removeChild(node);
            }, 1750);
          })(heart);
        }
      };

      pets.addEventListener("click", function () {
        pets.classList.remove("is-petting");
        void pets.offsetWidth;
        pets.classList.add("is-petting");

        window.clearTimeout(petTimer);
        petTimer = window.setTimeout(function () { pets.classList.remove("is-petting"); }, 1950);

        spawnHearts();
        announce("Carinho feito. O cachorro e o gato aprovaram.");
      });

      pets.addEventListener("pointerleave", function () {
        // Os olhos voltam ao centro quando o ponteiro sai do cenário.
        if (!isFinePointer()) resetEyes();
      });
    }

    /* ----------------------------------------------------------------------
       Limpeza de estados de ponteiro
       ---------------------------------------------------------------------- */

    function resetPointerChrome() {
      if (pointerGlow) pointerGlow.classList.remove("is-active");
      lastPointer.has = false;
      resetEyes();
      resetCallbacks.forEach(function (fn) { try { fn(); } catch (err) { /* ignora */ } });
    }

    document.addEventListener("mouseleave", resetPointerChrome);
    window.addEventListener("blur", resetPointerChrome);

    document.addEventListener("visibilitychange", function () {
      docEl.classList.toggle("is-document-hidden", document.hidden);
    });

    // Estado inicial da interface de rolagem.
    requestScrollUI();
  }

  window.PedroUI = {
    init: init,
    bindSlider: bindSlider,
    clamp: clamp,
    prefersReducedMotion: prefersReduced,
    isFinePointer: isFinePointer
  };
})();
