/* ==========================================================================
   PEDRO — app.js
   Inicialização: liga o controlador de áudio à interface (player flutuante,
   cartão da trilha, prompt de autoplay, waveform e sliders acessíveis).
   ========================================================================== */

(function () {
  "use strict";

  var CONFIG = window.PEDRO_CONFIG || {};
  var AUDIO_CFG = CONFIG.audio || {};
  var TRACK = CONFIG.track || { title: "Poster Boy", artist: "2hollis", fallbackDuration: 121.26 };
  var PEDRO = window.PEDRO = window.PEDRO || {};
  var errors = PEDRO.errors = PEDRO.errors || [];
  PEDRO.ready = false;

  var MESSAGES = {
    idle: "trilha deste lugar",
    loading: "sintonizando…",
    blocked: "toque para ativar o som",
    playing: "tocando agora · em loop",
    pausing: "pausando…",
    paused: "em pausa — o som espera",
    error: "som indisponível"
  };
  if (CONFIG.messages) {
    Object.keys(CONFIG.messages).forEach(function (key) { MESSAGES[key] = CONFIG.messages[key]; });
  }

  var COPY = {
    idle: { play: "Reproduzir Poster Boy", track: "Ouvir agora" },
    loading: { play: "Carregando Poster Boy", track: "Sintonizando…" },
    blocked: { play: "Ativar o som e ouvir Poster Boy", track: "Ativar o som" },
    playing: { play: "Pausar Poster Boy", track: "Pausar" },
    pausing: { play: "Retomar Poster Boy", track: "Retomar" },
    paused: { play: "Continuar Poster Boy", track: "Continuar" },
    error: { play: "Som indisponível", track: "Som indisponível" }
  };

  function recordError(label, err) {
    errors.push({ label: label, message: err && err.message ? err.message : String(err) });
  }

  function one(selector) { return document.querySelector(selector); }
  function all(selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)); }
  function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
  function pad2(value) { return value < 10 ? "0" + value : String(value); }

  function formatTime(seconds) {
    if (window.PedroAudio && typeof window.PedroAudio.formatTime === "function") {
      return window.PedroAudio.formatTime(seconds);
    }
    var total = Math.max(0, Math.floor(Number(seconds) || 0));
    return Math.floor(total / 60) + ":" + pad2(total % 60);
  }

  function fallbackWaveform() {
    var bars = [];
    for (var i = 0; i < 128; i++) {
      var x = i / 127;
      bars.push(0.38 + 0.34 * Math.sin(x * Math.PI * 3.2) * Math.sin(x * Math.PI * 3.2) + 0.16 * Math.abs(Math.sin(i * 0.83)));
    }
    return bars;
  }

  /* ------------------------------------------------------------------------
     Referências do DOM
     ------------------------------------------------------------------------ */

  function getElements() {
    return {
      root: document.documentElement,
      body: document.body,
      audio: document.getElementById("poster-boy"),
      player: document.getElementById("player"),
      prompt: document.getElementById("listen-prompt"),
      gate: document.getElementById("gate"),
      gateEnter: document.getElementById("gate-enter"),
      gateSkip: document.getElementById("gate-skip"),
      playerPlay: document.getElementById("player-play"),
      playerSeek: document.getElementById("player-seek"),
      playerCurrent: document.getElementById("player-current"),
      playerDuration: document.getElementById("player-duration"),
      playerVolume: document.getElementById("player-volume"),
      playerMute: document.getElementById("player-mute"),
      playerStatus: document.getElementById("player-status"),
      trackToggle: document.getElementById("track-toggle"),
      trackLabel: one("[data-track-label]"),
      trackStatuses: all("[data-track-status]"),
      trackCurrents: all("[data-track-current]"),
      trackDurations: all("[data-track-duration]"),
      menuStatuses: all("[data-menu-status]"),
      waveform: document.getElementById("waveform"),
      waveBase: document.getElementById("wave-base"),
      waveFill: document.getElementById("wave-fill"),
      announcer: document.getElementById("announcer")
    };
  }

  function boot() {
    var els = getElements();
    var durationFallback = typeof TRACK.fallbackDuration === "number" ? TRACK.fallbackDuration : 121.26;

    /* Interações visuais gerais */
    try {
      if (window.PedroUI) window.PedroUI.init();
    } catch (err) {
      recordError("ui", err);
    }

    /* Waveform (128 barras) */
    try {
      var values = (Array.isArray(window.PEDRO_WAVEFORM) && window.PEDRO_WAVEFORM.length) ? window.PEDRO_WAVEFORM : fallbackWaveform();
      buildBars(els, values);
    } catch (err) {
      recordError("waveform", err);
    }

    var controller = null;
    if (els.audio && window.PedroAudio && typeof window.PedroAudio.create === "function") {
      try {
        controller = window.PedroAudio.create(els.audio);
      } catch (err) {
        recordError("audio", err);
        controller = null;
      }
    } else {
      recordError("audio", new Error("Controlador de áudio indisponível."));
    }

    if (!controller) {
      paintUnavailable(els);
      var earlyGateState = {};
      setupGate(null, earlyGateState);
      finishBoot(els, null, earlyGateState);
      return;
    }

    PEDRO.audio = controller;

    var ui = {
      playerDrag: null,
      waveformDrag: null,
      volumeDrag: null,
      lastAriaSecond: -1,
      lastAriaDuration: -1,
      lastDurationText: "",
      lastState: "idle",
      autoplayTimer: null,
      autoplayScheduled: false,
      seekStep: typeof AUDIO_CFG.seekStepSeconds === "number" ? AUDIO_CFG.seekStepSeconds : 5,
      volumeStep: typeof AUDIO_CFG.volumeStep === "number" ? AUDIO_CFG.volumeStep : 0.05
    };

    function getDuration(snapshot) {
      if (snapshot && typeof snapshot.duration === "number" && isFinite(snapshot.duration)) return snapshot.duration;
      var d = controller.getDuration();
      return (typeof d === "number" && isFinite(d) && d > 0) ? d : durationFallback;
    }

    function announce(message) {
      if (!els.announcer) return;
      els.announcer.textContent = "";
      window.setTimeout(function () { els.announcer.textContent = message; }, 30);
    }

    function isDraggingSeek() {
      return ui.playerDrag != null || ui.waveformDrag != null;
    }

    /* ----------------------------------------------------------------------
       Pintura de progresso, tempo e ARIA
       ---------------------------------------------------------------------- */

    function paintProgress(ratio, duration) {
      var p = clamp(Number(ratio) || 0, 0, 1);
      var dur = (typeof duration === "number" && isFinite(duration) && duration > 0) ? duration : getDuration();
      var time = p * dur;
      var timeText = formatTime(time);
      var durText = formatTime(dur);
      var sec = Math.round(time);
      var durSec = Math.round(dur);

      if (els.playerSeek) els.playerSeek.style.setProperty("--value", p.toFixed(4));
      if (els.waveform) els.waveform.style.setProperty("--progress", p.toFixed(4));
      if (els.waveFill) els.waveFill.style.clipPath = "inset(0 " + ((1 - p) * 100).toFixed(3) + "% 0 0)";

      if (els.playerCurrent) els.playerCurrent.textContent = timeText;
      els.trackCurrents.forEach(function (node) { node.textContent = timeText; });

      if (durText !== ui.lastDurationText) {
        ui.lastDurationText = durText;
        if (els.playerDuration) els.playerDuration.textContent = durText;
        els.trackDurations.forEach(function (node) { node.textContent = durText; });
      }

      if (sec !== ui.lastAriaSecond || durSec !== ui.lastAriaDuration) {
        ui.lastAriaSecond = sec;
        ui.lastAriaDuration = durSec;
        var text = timeText + " de " + durText;
        [els.playerSeek, els.waveform].forEach(function (slider) {
          if (!slider) return;
          slider.setAttribute("aria-valuemax", String(Math.max(1, Math.round(dur))));
          slider.setAttribute("aria-valuenow", String(Math.round(time)));
          slider.setAttribute("aria-valuetext", text);
        });
      }
    }

    function paintFromSnapshot(snapshot) {
      var dur = getDuration(snapshot);
      var p = snapshot && typeof snapshot.progress === "number" ? snapshot.progress : (snapshot && snapshot.currentTime ? snapshot.currentTime / dur : 0);
      paintProgress(p, dur);
    }

    function paintVolume(snapshot) {
      if (!els.playerVolume) return;
      var vol = snapshot && typeof snapshot.volume === "number" ? snapshot.volume : controller.volume;
      var muted = snapshot ? !!snapshot.muted : controller.muted;
      var effective = ui.volumeDrag != null ? ui.volumeDrag : (muted ? 0 : vol);
      var pct = Math.round(clamp(effective, 0, 1) * 100);

      els.playerVolume.style.setProperty("--value", clamp(effective, 0, 1).toFixed(4));
      els.playerVolume.setAttribute("aria-valuenow", String(pct));
      els.playerVolume.setAttribute("aria-valuetext", pct + "%");

      if (els.playerMute) {
        var silent = (muted ? 0 : vol) <= 0.001;
        els.playerMute.setAttribute("aria-pressed", silent ? "true" : "false");
        els.playerMute.setAttribute("aria-label", silent ? "Reativar som" : "Silenciar");
        els.playerMute.setAttribute("title", silent ? "Reativar som" : "Silenciar");
      }
    }

    /* ----------------------------------------------------------------------
       Estados (botões, status, prompt)
       ---------------------------------------------------------------------- */

    function updateStateUI(snapshot) {
      var state = snapshot && snapshot.state ? snapshot.state : "idle";
      var copy = COPY[state] || COPY.idle;
      var status = MESSAGES[state] || MESSAGES.idle;
      var previous = snapshot && snapshot.previous ? snapshot.previous : ui.lastState;
      var source = snapshot && snapshot.source ? snapshot.source : "init";

      els.root.setAttribute("data-audio-state", state);
      if (els.player) els.player.setAttribute("data-state", state);

      if (els.prompt) {
        var shouldShowPrompt = state === "blocked";
        if (els.prompt.hidden === shouldShowPrompt) els.prompt.hidden = !shouldShowPrompt;
        els.prompt.setAttribute("aria-label", "Ativar trilha e ouvir " + TRACK.title + ", de " + TRACK.artist);
      }

      if (els.playerStatus) els.playerStatus.textContent = status;
      els.trackStatuses.forEach(function (node) { node.textContent = status; });
      els.menuStatuses.forEach(function (node) { node.textContent = status; });

      if (els.playerPlay) {
        els.playerPlay.setAttribute("aria-label", copy.play);
        els.playerPlay.disabled = state === "error";
      }
      if (els.trackToggle) {
        els.trackToggle.setAttribute("aria-label", copy.play);
        els.trackToggle.disabled = state === "error";
      }
      if (els.trackLabel) els.trackLabel.textContent = copy.track;

      if (els.playerSeek) els.playerSeek.setAttribute("aria-disabled", state === "error" ? "true" : "false");
      if (els.waveform) els.waveform.setAttribute("aria-disabled", state === "error" ? "true" : "false");

      if (state !== previous) {
        if (state === "blocked") {
          announce("O som está esperando. Ative a trilha para ouvir " + TRACK.title + ".");
        } else if (state === "error") {
          announce("Não foi possível carregar a música. O restante do site continua disponível.");
        } else if (state === "playing" && (source === "prompt" || source === "user" || source === "media-session" || source === "gate")) {
          announce("Tocando " + TRACK.title + ", de " + TRACK.artist + ".");
        }
      }

      ui.lastState = state;
    }

    /* ----------------------------------------------------------------------
       Sliders de progresso (player e waveform)
       ---------------------------------------------------------------------- */

    function seekPreview(ratio, key) {
      var p = clamp(ratio, 0, 1);
      ui[key] = p;
      paintProgress(p, getDuration());
    }

    function seekCommit(ratio, key) {
      var p = clamp(ratio, 0, 1);
      ui[key] = null;
      var dur = getDuration();
      var ok = controller.seek(p * dur);
      if (!ok) {
        var snap = controller.snapshot();
        paintProgress(snap.progress, getDuration(snap));
      } else {
        paintProgress(p, dur);
      }
    }

    function seekCancel(key) {
      ui[key] = null;
      if (!isDraggingSeek()) paintFromSnapshot(controller.snapshot());
    }

    function seekKeyDown(event) {
      var dur = getDuration();
      var current = controller.getCurrentTime();
      var step = ui.seekStep;
      var handled = true;

      switch (event.key) {
        case "ArrowRight":
        case "ArrowUp":
          controller.seek(current + step);
          break;
        case "ArrowLeft":
        case "ArrowDown":
          controller.seek(current - step);
          break;
        case "PageUp":
          controller.seek(current + dur * 0.1);
          break;
        case "PageDown":
          controller.seek(current - dur * 0.1);
          break;
        case "Home":
          controller.seek(0);
          break;
        case "End":
          controller.seek(dur);
          break;
        default:
          handled = false;
      }

      if (handled) event.preventDefault();
    }

    if (els.playerSeek && window.PedroUI) {
      window.PedroUI.bindSlider(els.playerSeek, {
        onStart: function (ratio) { seekPreview(ratio, "playerDrag"); },
        onMove: function (ratio) { seekPreview(ratio, "playerDrag"); },
        onEnd: function (ratio) { seekCommit(ratio, "playerDrag"); },
        onCancel: function () { seekCancel("playerDrag"); },
        onKeyDown: seekKeyDown
      });
    }

    if (els.waveform && window.PedroUI) {
      window.PedroUI.bindSlider(els.waveform, {
        onStart: function (ratio) { seekPreview(ratio, "waveformDrag"); },
        onMove: function (ratio) { seekPreview(ratio, "waveformDrag"); },
        onEnd: function (ratio) { seekCommit(ratio, "waveformDrag"); },
        onCancel: function () { seekCancel("waveformDrag"); },
        onKeyDown: seekKeyDown
      });
    }

    /* ----------------------------------------------------------------------
       Slider de volume
       ---------------------------------------------------------------------- */

    function volumeKeyDown(event) {
      var base = controller.volume;
      var step = ui.volumeStep;
      var value = null;

      switch (event.key) {
        case "ArrowRight":
        case "ArrowUp": value = base + step; break;
        case "ArrowLeft":
        case "ArrowDown": value = base - step; break;
        case "PageUp": value = base + step * 2; break;
        case "PageDown": value = base - step * 2; break;
        case "Home": value = 0; break;
        case "End": value = 1; break;
        default: break;
      }

      if (value === null) return;
      event.preventDefault();
      ui.volumeDrag = null;
      controller.setVolume(clamp(value, 0, 1));
    }

    if (els.playerVolume && window.PedroUI) {
      window.PedroUI.bindSlider(els.playerVolume, {
        onStart: function (ratio) {
          ui.volumeDrag = clamp(ratio, 0, 1);
          paintVolume(controller.snapshot());
        },
        onMove: function (ratio) {
          ui.volumeDrag = clamp(ratio, 0, 1);
          paintVolume(controller.snapshot());
        },
        onEnd: function (ratio) {
          var value = clamp(ratio, 0, 1);
          ui.volumeDrag = null;
          controller.setVolume(value);
        },
        onCancel: function () {
          ui.volumeDrag = null;
          paintVolume(controller.snapshot());
        },
        onKeyDown: volumeKeyDown
      });
    }

    /* ----------------------------------------------------------------------
       Botões
       ---------------------------------------------------------------------- */

    function onToggleClick(event) {
      if (event && typeof event.preventDefault === "function") event.preventDefault();
      controller.toggle();
    }

    if (els.playerPlay) els.playerPlay.addEventListener("click", onToggleClick);
    if (els.trackToggle) els.trackToggle.addEventListener("click", onToggleClick);

    if (els.playerMute) {
      els.playerMute.addEventListener("click", function () {
        controller.toggleMute();
      });
    }

    if (els.prompt) {
      els.prompt.addEventListener("click", function () {
        controller.play({ source: "prompt" });
      });
    }

    // Quando o autoplay é bloqueado, um clique em qualquer área "neutra" do
    // player ou do cartão da trilha também inicia a música (sem atrapalhar
    // botões e sliders, que continuam com suas próprias funções).
    function startFromSurface(event) {
      if (controller.state !== "blocked") return;
      var target = event.target;
      if (target && typeof target.closest === "function" && target.closest("button, a, input, [role='slider']")) return;
      controller.play({ source: "prompt" });
    }

    if (els.player) els.player.addEventListener("click", startFromSurface);
    var trackCard = one(".track-card");
    if (trackCard) trackCard.addEventListener("click", startFromSurface);

    /* ----------------------------------------------------------------------
       Eventos do controlador
       ---------------------------------------------------------------------- */

    controller.on("statechange", function (snapshot) {
      updateStateUI(snapshot);
    });

    controller.on("tick", function (info) {
      if (isDraggingSeek()) return;
      paintProgress(info.progress, info.duration);
    });

    controller.on("meta", function (snapshot) {
      if (!isDraggingSeek()) paintFromSnapshot(snapshot);
    });

    controller.on("volumechange", function (snapshot) {
      paintVolume(snapshot);
    });

    controller.on("seek", function (snapshot) {
      if (!isDraggingSeek()) paintFromSnapshot(snapshot);
    });

    /* ----------------------------------------------------------------------
       Tela de entrada (gate de som)
       Cobre o site até o visitante clicar. O clique é a ativação que os
       navegadores exigem para liberar áudio: "Entrar e ouvir" começa a
       trilha com fade; "entrar sem som" apenas abre o site em silêncio.
       ---------------------------------------------------------------------- */
    function setupGate(ctrl, state) {
      var enabled = !(CONFIG.gate && CONFIG.gate.enabled === false);
      if (!enabled || !els.gate || !els.gateEnter) {
        state.gateActive = false;
        return false;
      }

      state.gateActive = true;
      var opened = false;
      var reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

      els.gate.classList.add("is-active");
      els.gate.removeAttribute("aria-hidden");
      els.root.classList.add("gate-open");

      function focusTitle() {
        var title = document.getElementById("hero-title");
        if (!title) return;
        if (!title.hasAttribute("tabindex")) title.setAttribute("tabindex", "-1");
        try { title.focus({ preventScroll: true }); } catch (err) { title.focus(); }
      }

      function openGate(withSound) {
        if (opened) return;
        opened = true;

        if (withSound && ctrl) {
          try { ctrl.play({ source: "gate" }); } catch (err) { recordError("gate", err); }
        }

        els.gate.classList.add("is-leaving");
        els.root.classList.remove("gate-open");
        focusTitle();

        window.setTimeout(function () {
          els.gate.classList.remove("is-active");
          els.gate.classList.remove("is-leaving");
          els.gate.setAttribute("aria-hidden", "true");
          if ("inert" in els.gate) els.gate.inert = true;
        }, reduceMotion ? 160 : 680);
      }

      els.gateEnter.addEventListener("click", function () { openGate(true); });
      if (els.gateSkip) {
        els.gateSkip.addEventListener("click", function () { openGate(false); });
      }

      // Cliques no fundo (fora do painel) também entram com som.
      els.gate.addEventListener("click", function (event) {
        if (event.target === els.gate) openGate(true);
      });

      // O foco fica preso nos dois botões enquanto a tela está aberta.
      els.gate.addEventListener("keydown", function (event) {
        if (event.key !== "Tab") return;
        var items = [els.gateEnter, els.gateSkip].filter(Boolean);
        if (!items.length) return;
        var first = items[0];
        var last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      });

      window.setTimeout(function () {
        if (opened) return;
        try { els.gateEnter.focus({ preventScroll: true }); } catch (err) { els.gateEnter.focus(); }
      }, 60);

      return true;
    }

    /* Estado inicial */
    var initial = controller.snapshot();
    updateStateUI(initial);
    paintFromSnapshot(initial);
    paintVolume(initial);

    /* Tela de entrada: enquanto ela está aberta, o autoplay agendado fica
       suspenso — quem dispara a música é o clique em "Entrar e ouvir". */
    setupGate(controller, ui);

    finishBoot(els, controller, ui);
  }

  function buildBars(els, values) {
    [els.waveBase, els.waveFill].forEach(function (layer) {
      if (!layer) return;
      layer.textContent = "";
      var frag = document.createDocumentFragment();
      for (var i = 0; i < values.length; i++) {
        var bar = document.createElement("span");
        bar.style.setProperty("--h", clamp(Number(values[i]) || 0.5, 0.08, 1).toFixed(3));
        frag.appendChild(bar);
      }
      layer.appendChild(frag);
    });
  }

  function paintUnavailable(els) {
    var status = MESSAGES.error;
    els.root.setAttribute("data-audio-state", "error");
    if (els.player) els.player.setAttribute("data-state", "error");
    if (els.prompt) els.prompt.hidden = true;
    if (els.playerStatus) els.playerStatus.textContent = status;
    els.trackStatuses.forEach(function (node) { node.textContent = status; });
    els.menuStatuses.forEach(function (node) { node.textContent = status; });
    if (els.playerPlay) { els.playerPlay.disabled = true; els.playerPlay.setAttribute("aria-label", COPY.error.play); }
    if (els.trackToggle) { els.trackToggle.disabled = true; els.trackToggle.setAttribute("aria-label", COPY.error.play); }
    if (els.trackLabel) els.trackLabel.textContent = COPY.error.track;
    [els.playerSeek, els.waveform].forEach(function (slider) {
      if (slider) slider.setAttribute("aria-disabled", "true");
    });
    if (els.playerCurrent) els.playerCurrent.textContent = "0:00";
    els.trackCurrents.forEach(function (node) { node.textContent = "0:00"; });
  }

  function finishBoot(els, controller, ui) {
    var started = false;

    function markLoaded() {
      if (started) return;
      started = true;
      els.root.classList.add("is-loaded");
      PEDRO.ready = true;

      // Com a tela de entrada ativa, quem dispara o som é o clique do
      // visitante — nada de autoplay agendado atrás do gate.
      if (!controller || !ui || ui.gateActive) return;

      var delay = typeof AUDIO_CFG.autoplayDelayMs === "number" ? AUDIO_CFG.autoplayDelayMs : 700;
      ui.autoplayTimer = window.setTimeout(function () {
        // Se a aba estiver oculta, tenta assim que ela voltar a ficar visível.
        if (document.hidden) {
          var onVisible = function () {
            if (document.hidden) return;
            document.removeEventListener("visibilitychange", onVisible);
            controller.tryAutoplay();
          };
          document.addEventListener("visibilitychange", onVisible);
        } else {
          controller.tryAutoplay();
        }
      }, delay);
    }

    // Aguarda as fontes locais (com limite) para a entrada acontecer já com a tipografia certa.
    var timer = window.setTimeout(markLoaded, 700);
    try {
      if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === "function") {
        var loads = [];
        if (typeof document.fonts.load === "function") {
          loads.push(document.fonts.load('400 1em "Instrument Serif"'));
          loads.push(document.fonts.load('italic 400 1em "Instrument Serif"'));
          loads.push(document.fonts.load('500 1em "Manrope"'));
          loads.push(document.fonts.load('400 1em "JetBrains Mono"'));
        }
        Promise.all(loads.map(function (p) { return p && p.catch ? p.catch(function () {}) : p; }))
          .then(function () { return document.fonts.ready; })
          .then(function () {
            window.clearTimeout(timer);
            // Um frame para o navegador aplicar os estilos iniciais antes de animar.
            window.requestAnimationFrame(markLoaded);
          })
          .catch(function () {
            window.clearTimeout(timer);
            window.requestAnimationFrame(markLoaded);
          });
      }
    } catch (err) {
      /* o temporizador acima garante a entrada */
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
