/* ==========================================================================
   PEDRO — audio.js
   Controlador do <audio>: autoplay cortês, fades, loop com respiro, seek,
   volume, mudo, persistência e Media Session opcional. Sem dependências.
   ========================================================================== */

(function () {
  "use strict";

  var CONFIG = window.PEDRO_CONFIG || {};
  var AUDIO = CONFIG.audio || {};
  var TRACK = CONFIG.track || {};

  var DEFAULTS = {
    defaultVolume: 0.55,
    fadeInMs: 1700,
    gateFadeInMs: 1500,
    resumeFadeInMs: 850,
    promptFadeInMs: 1000,
    pauseFadeOutMs: 420,
    loopFadeOutMs: 1100,
    loopFadeInMs: 900,
    seekStepSeconds: 5,
    volumeStep: 0.05,
    storageKey: "pedro.audio.v1"
  };

  var SETTINGS = {};
  Object.keys(DEFAULTS).forEach(function (key) {
    SETTINGS[key] = typeof AUDIO[key] === "number" || typeof AUDIO[key] === "string" ? AUDIO[key] : DEFAULTS[key];
  });
  SETTINGS.fallbackDuration = typeof TRACK.fallbackDuration === "number" ? TRACK.fallbackDuration : 121.26;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function clamp01(value) {
    return clamp(Number(value) || 0, 0, 1);
  }

  function smoothstep(value) {
    var t = clamp01(value);
    return t * t * (3 - 2 * t);
  }

  function PedroAudioController(audio, options) {
    if (!audio) throw new Error("PedroAudioController: elemento <audio> ausente.");

    options = options || {};
    this.audio = audio;
    this.settings = SETTINGS;
    this._timing = options.timing || {};

    this.state = "idle";
    this.volume = SETTINGS.defaultVolume;
    this.muted = false;
    this._lastNonZeroVolume = SETTINGS.defaultVolume;

    this.fadeLevel = 0;
    this._fadeFrom = 0;
    this._fadeToTarget = null;
    this._fadeElapsed = 0;
    this._fadeDur = 0;

    this.loopLevel = 1;
    this._loopFadeStart = null;
    this._loopElapsed = 0;
    this._lastTickNow = null;
    this._lastTime = null;
    this._seekGuardUntil = 0;

    this._currentGain = 0;
    this._raf = null;
    this._playToken = 0;
    this._listeners = {};
    this._destroyed = false;
    this._autoAttempted = false;

    this._nativeVolume = true;
    this._audioCtx = null;
    this._fallbackGain = null;

    this._source = "init";
    this._mediaSessionReady = false;
    this._lastPositionUpdate = 0;
    this._hasMetadata = false;

    this._loadPrefs();
    this._init();
  }

  /* ------------------------------------------------------------------------
     Configuração e listeners
     ------------------------------------------------------------------------ */

  PedroAudioController.prototype._now = function () {
    return (window.performance && performance.now) ? performance.now() : Date.now();
  };

  PedroAudioController.prototype._ms = function (name, fallback) {
    var value = this._timing && this._timing[name];
    return typeof value === "number" ? value : fallback;
  };

  PedroAudioController.prototype._init = function () {
    var self = this;

    try {
      this.audio.loop = true;
      this.audio.preload = "metadata";
    } catch (err) { /* atributos são opcionais */ }

    this._nativeVolume = this._detectNativeVolume();
    if (!this._nativeVolume) {
      try { this.audio.volume = 1; } catch (err) { /* sem suporte a volume */ }
    }

    this._onError = function () { self._handleMediaError(); };
    this._onPause = function () { self._handleNativePause(); };
    this._onEnded = function () { self._handleEnded(); };
    this._onMeta = function () { self._handleMetadata(); };

    this.audio.addEventListener("error", this._onError);
    this.audio.addEventListener("pause", this._onPause);
    this.audio.addEventListener("ended", this._onEnded);
    this.audio.addEventListener("loadedmetadata", this._onMeta);
    this.audio.addEventListener("durationchange", this._onMeta);

    if (this.audio.readyState >= 1) this._hasMetadata = true;

    this.fadeLevel = 0;
    this._fadeToTarget = null;
    this.loopLevel = 1;
    this._applyVolume();

    // Garante que elementos com atributos inconsistentes comecem silenciosos.
    if (!this.audio.paused) {
      try { this.audio.pause(); } catch (err) { /* ignora */ }
    }
  };

  PedroAudioController.prototype._detectNativeVolume = function () {
    try {
      var original = this.audio.volume;
      this.audio.volume = 0.123;
      var writable = Math.abs(this.audio.volume - 0.123) < 0.01;
      this.audio.volume = original;
      return writable;
    } catch (err) {
      return false;
    }
  };

  /* ------------------------------------------------------------------------
     Eventos internos
     ------------------------------------------------------------------------ */

  PedroAudioController.prototype.on = function (type, listener) {
    if (typeof listener !== "function") return function () {};
    if (!this._listeners[type]) this._listeners[type] = [];
    this._listeners[type].push(listener);
    var self = this;
    return function () { self.off(type, listener); };
  };

  PedroAudioController.prototype.off = function (type, listener) {
    var list = this._listeners[type];
    if (!list) return;
    var index = list.indexOf(listener);
    if (index >= 0) list.splice(index, 1);
  };

  PedroAudioController.prototype._emit = function (type, detail) {
    var list = this._listeners[type];
    if (!list || !list.length) return;
    var copy = list.slice();
    for (var i = 0; i < copy.length; i++) {
      try {
        copy[i](detail, this);
      } catch (err) {
        // Um erro em um observador de interface nunca deve interromper o áudio.
      }
    }
  };

  PedroAudioController.prototype._setState = function (next, detail) {
    if (this.state === next) return;
    var previous = this.state;
    this.state = next;

    var snapshot = this.snapshot();
    snapshot.previous = previous;
    if (detail) {
      Object.keys(detail).forEach(function (key) {
        if (key !== "state") snapshot[key] = detail[key];
      });
    }

    this._updateMediaSessionState();
    this._emit("statechange", snapshot);
  };

  /* ------------------------------------------------------------------------
     Preferências (volume e mudo)
     ------------------------------------------------------------------------ */

  PedroAudioController.prototype._loadPrefs = function () {
    var prefs = null;
    try {
      var raw = window.localStorage.getItem(SETTINGS.storageKey);
      if (raw) prefs = JSON.parse(raw);
    } catch (err) { prefs = null; }

    if (prefs && typeof prefs === "object") {
      if (typeof prefs.volume === "number" && isFinite(prefs.volume)) {
        this.volume = clamp01(prefs.volume);
      }
      if (typeof prefs.muted === "boolean") {
        this.muted = prefs.muted;
      }
    }

    if (this.volume > 0.001) {
      this._lastNonZeroVolume = this.volume;
    } else {
      this.volume = SETTINGS.defaultVolume;
      this._lastNonZeroVolume = SETTINGS.defaultVolume;
      this.muted = false;
    }
  };

  PedroAudioController.prototype._savePrefs = function () {
    try {
      window.localStorage.setItem(SETTINGS.storageKey, JSON.stringify({
        volume: Math.round(this.volume * 1000) / 1000,
        muted: !!this.muted
      }));
    } catch (err) { /* armazenamento é opcional */ }
  };

  /* ------------------------------------------------------------------------
     Tempo e volume
     ------------------------------------------------------------------------ */

  PedroAudioController.prototype._rawDuration = function () {
    var d = this.audio.duration;
    return (typeof d === "number" && isFinite(d) && d > 0) ? d : null;
  };

  PedroAudioController.prototype.getDuration = function () {
    return this._rawDuration() || SETTINGS.fallbackDuration;
  };

  PedroAudioController.prototype.getCurrentTime = function () {
    var t = this.audio.currentTime;
    if (typeof t !== "number" || !isFinite(t) || t < 0) t = 0;
    return clamp(t, 0, this.getDuration());
  };

  PedroAudioController.prototype.isSeekable = function () {
    return this.audio.readyState >= 1 && !!this._rawDuration();
  };

  PedroAudioController.prototype.getEffectiveVolume = function () {
    return this.muted ? 0 : this.volume;
  };

  PedroAudioController.prototype.snapshot = function () {
    var duration = this.getDuration();
    var currentTime = this.getCurrentTime();
    return {
      state: this.state,
      volume: this.volume,
      muted: this.muted,
      effectiveVolume: this.getEffectiveVolume(),
      duration: duration,
      currentTime: currentTime,
      progress: duration > 0 ? clamp01(currentTime / duration) : 0,
      source: this._source,
      hasMetadata: this._hasMetadata
    };
  };

  PedroAudioController.prototype._applyVolume = function () {
    var effective = clamp01((this.muted ? 0 : this.volume) * this.fadeLevel * this.loopLevel);
    this._currentGain = effective;

    if (this._fallbackGain && this._audioCtx) {
      try {
        this._fallbackGain.gain.setTargetAtTime(effective, this._audioCtx.currentTime, 0.025);
      } catch (err) {
        try { this._fallbackGain.gain.value = effective; } catch (err2) { /* ignora */ }
      }
      return;
    }

    try { this.audio.volume = effective; } catch (err) { /* volume somente leitura */ }
  };

  PedroAudioController.prototype._fadeTo = function (target, duration) {
    this._fadeFrom = this.fadeLevel;
    this._fadeToTarget = target;
    this._fadeElapsed = 0;
    this._fadeDur = Math.max(16, typeof duration === "number" ? duration : 16);
  };

  /* ------------------------------------------------------------------------
     Reprodução
     ------------------------------------------------------------------------ */

  PedroAudioController.prototype.tryAutoplay = function () {
    if (this._destroyed || this._autoAttempted) return Promise.resolve(false);
    this._autoAttempted = true;
    if (this.state !== "idle") return Promise.resolve(this.state === "playing");
    return this.play({ source: "autoplay" });
  };

  PedroAudioController.prototype.play = function (options) {
    var self = this;
    options = options || {};
    var source = options.source || "user";

    if (this._destroyed || this.state === "error") return Promise.resolve(false);

    if (this.state === "playing") {
      if (this._fadeToTarget !== 1 && this.fadeLevel < 1) {
        this._fadeTo(1, this._ms("resumeFadeInMs", SETTINGS.resumeFadeInMs));
      }
      return Promise.resolve(true);
    }

    if (this.state === "pausing") {
      this._fadeTo(1, this._ms("resumeFadeInMs", SETTINGS.resumeFadeInMs));
      this._setState("playing", { source: source });
      this._ensureLoop();
      return Promise.resolve(true);
    }

    if (this.state === "loading") return Promise.resolve(false);

    // paused, idle ou blocked: começa do silêncio e sobe suavemente.
    var token = ++this._playToken;
    this.fadeLevel = 0;
    this._fadeFrom = 0;
    this._fadeToTarget = null;
    this._fadeDur = 0;
    this._loopFadeStart = null;
    this._lastTime = null;
    this._source = source;

    if (!this._nativeVolume || this._fallbackGain) {
      if (!this._fallbackGain) this._initWebAudioFallback();
      if (this._audioCtx && this._audioCtx.state === "suspended") {
        try {
          var resumePromise = this._audioCtx.resume();
          if (resumePromise && typeof resumePromise.catch === "function") resumePromise.catch(function () {});
        } catch (err) { /* contexto opcional */ }
      }
    }

    this._applyVolume();
    this._setState("loading", { source: source });

    var playPromise;
    try {
      playPromise = this.audio.play();
    } catch (err) {
      this._handlePlayRejection(err, token, source);
      return Promise.resolve(false);
    }

    if (!playPromise || typeof playPromise.then !== "function") {
      // Navegadores muito antigos: o evento "playing" confirma o início.
      this._onPlayStarted(token, source);
      return Promise.resolve(true);
    }

    return playPromise.then(function () {
      if (token !== self._playToken || self._destroyed) return false;
      if (self.state !== "loading") return self.state === "playing";
      self._onPlayStarted(token, source);
      return true;
    }, function (err) {
      return self._handlePlayRejection(err, token, source);
    });
  };

  PedroAudioController.prototype._onPlayStarted = function (token, source) {
    if (token !== this._playToken || this._destroyed) return;
    var duration = this._rawDuration();

    this._lastTickNow = null;
    this._lastTime = null;
    this._seekGuardUntil = 0;
    this._loopFadeStart = null;
    this.loopLevel = 1;

    if (duration) {
      var remaining = duration - this.getCurrentTime();
      var loopOutSec = this._ms("loopFadeOutMs", SETTINGS.loopFadeOutMs) / 1000;
      if (remaining > 0 && remaining <= loopOutSec) {
        this.loopLevel = smoothstep(remaining / loopOutSec);
      }
    }

    var fadeMs = this._ms("resumeFadeInMs", SETTINGS.resumeFadeInMs);
    if (source === "autoplay") fadeMs = this._ms("fadeInMs", SETTINGS.fadeInMs);
    else if (source === "gate") fadeMs = this._ms("gateFadeInMs", SETTINGS.gateFadeInMs);
    else if (source === "prompt") fadeMs = this._ms("promptFadeInMs", SETTINGS.promptFadeInMs);
    else if (source === "user") fadeMs = this._ms("resumeFadeInMs", SETTINGS.resumeFadeInMs);

    this.fadeLevel = 0;
    this._fadeTo(1, fadeMs);
    this._applyVolume();

    this._setupMediaSession();
    this._setState("playing", { source: source });
    this._ensureLoop();
  };

  PedroAudioController.prototype._handlePlayRejection = function (err, token, source) {
    if (token !== this._playToken || this._destroyed) return false;

    var name = (err && err.name) ? String(err.name) : "";

    if (name === "NotAllowedError" || name === "SecurityError") {
      this._stopAtSilence();
      this._setState("blocked", { source: source, reason: "autoplay" });
      return false;
    }

    if (name === "AbortError") {
      if (this.state === "loading" && !this.audio.error) {
        this._stopAtSilence();
        this._setState("paused", { source: source, reason: "aborted" });
      }
      return false;
    }

    this._stopAtSilence();
    this._setState("error", { source: source, reason: name || "play-failed" });
    return false;
  };

  PedroAudioController.prototype._stopAtSilence = function () {
    this.fadeLevel = 0;
    this._fadeFrom = 0;
    this._fadeToTarget = null;
    this._fadeDur = 0;
    this.loopLevel = 1;
    this._loopFadeStart = null;
    this._applyVolume();
  };

  PedroAudioController.prototype.pause = function () {
    if (this._destroyed) return;

    if (this.state === "loading") {
      this._playToken++;
      this._stopAtSilence();
      try { this.audio.pause(); } catch (err) { /* ignora */ }
      this._setState("paused", { source: "user" });
      return;
    }

    if (this.state === "pausing") return;
    if (this.state !== "playing") return;

    this._fadeTo(0, this._ms("pauseFadeOutMs", SETTINGS.pauseFadeOutMs));
    this._setState("pausing", { source: "user" });
    this._ensureLoop();
  };

  PedroAudioController.prototype.toggle = function () {
    if (this.state === "playing") {
      this.pause();
      return Promise.resolve(false);
    }
    if (this.state === "pausing") {
      return this.play({ source: "user" });
    }
    if (this.state === "loading") {
      this.pause();
      return Promise.resolve(false);
    }
    if (this.state === "blocked" || this.state === "paused" || this.state === "idle") {
      return this.play({ source: "user" });
    }
    return Promise.resolve(false);
  };

  PedroAudioController.prototype._finishPause = function () {
    this.fadeLevel = 0;
    this._fadeFrom = 0;
    this._fadeToTarget = null;
    this._fadeDur = 0;
    this._applyVolume();
    this._setState("paused", { source: "fade" });
    try { this.audio.pause(); } catch (err) { /* ignora */ }
  };

  /* ------------------------------------------------------------------------
     Loop de animação (fades, loop com fade, progresso)
     ------------------------------------------------------------------------ */

  PedroAudioController.prototype._ensureLoop = function () {
    if (this._raf != null || this._destroyed) return;
    var self = this;

    var step = function (now) {
      self._raf = null;
      if (self._destroyed) return;

      self._tick(now);

      if (self.state === "playing" || self.state === "pausing" || self.state === "loading") {
        self._raf = window.requestAnimationFrame(step);
      } else {
        self._lastTickNow = null;
      }
    };

    this._raf = window.requestAnimationFrame(step);
  };

  PedroAudioController.prototype._tick = function (now) {
    var dur = this._rawDuration();
    var t = this.getCurrentTime();
    var loopOutSec = this._ms("loopFadeOutMs", SETTINGS.loopFadeOutMs) / 1000;
    var loopInMs = this._ms("loopFadeInMs", SETTINGS.loopFadeInMs);

    // Tempo acumulado por quadro (com limite) mantém os fades suaves mesmo se o
    // navegador engasgar e o rAF demorar alguns quadros para ser chamado de novo.
    var dt = this._lastTickNow == null ? 16 : clamp(now - this._lastTickNow, 0, 64);
    this._lastTickNow = now;

    if (this.state === "playing" && dur) {
      var wrapped = false;
      if (this._lastTime != null && now >= this._seekGuardUntil) {
        wrapped = this._lastTime > dur - 3 && t < Math.min(5, dur * 0.5) && t + 0.2 < this._lastTime;
      }

      if (wrapped) {
        this.loopLevel = 0;
        this._loopFadeStart = now;
        this._loopElapsed = 0;
      } else if (this._loopFadeStart != null) {
        this._loopElapsed += dt;
        var loopProgress = clamp01(this._loopElapsed / loopInMs);
        this.loopLevel = smoothstep(loopProgress);
        if (loopProgress >= 1) {
          this.loopLevel = 1;
          this._loopFadeStart = null;
        }
      }

      var remaining = dur - t;
      if (remaining <= loopOutSec) {
        this.loopLevel = smoothstep(clamp01(remaining / loopOutSec));
      } else if (this._loopFadeStart == null) {
        this.loopLevel = 1;
      }
    }

    if (this._fadeToTarget != null) {
      this._fadeElapsed += dt;
      var p = clamp01(this._fadeElapsed / this._fadeDur);
      this.fadeLevel = this._fadeFrom + (this._fadeToTarget - this._fadeFrom) * smoothstep(p);

      if (p >= 1) {
        this.fadeLevel = this._fadeToTarget;
        var target = this._fadeToTarget;
        this._fadeToTarget = null;

        if (target === 0 && this.state === "pausing") {
          this._lastTime = t;
          this._finishPause();
          this._emitTick(now, t, dur);
          return;
        }
      }
    }

    this._applyVolume();
    this._lastTime = t;

    this._emitTick(now, t, dur);
    this._updateMediaSessionPosition(now, t, dur);
  };

  PedroAudioController.prototype._emitTick = function (now, t, dur) {
    var duration = dur || this.getDuration();
    var time = typeof t === "number" ? t : this.getCurrentTime();
    this._emit("tick", {
      time: time,
      duration: duration,
      progress: duration > 0 ? clamp01(time / duration) : 0
    });
  };

  /* ------------------------------------------------------------------------
     Seek e volume
     ------------------------------------------------------------------------ */

  PedroAudioController.prototype.seek = function (seconds) {
    if (this._destroyed || this.state === "error") return false;
    var dur = this._rawDuration();
    if (!dur || this.audio.readyState < 1) return false;

    var target = Number(seconds);
    if (!isFinite(target)) return false;

    // Um centésimo antes do fim evita disparos de "ended" ao arrastar até a ponta.
    target = clamp(target, 0, Math.max(0, dur - 0.05));

    try {
      this.audio.currentTime = target;
    } catch (err) {
      return false;
    }

    var now = this._now();
    this._lastTime = target;
    this._seekGuardUntil = now + 600;
    this._loopFadeStart = null;

    if (this.state === "playing") {
      var loopOutSec = this._ms("loopFadeOutMs", SETTINGS.loopFadeOutMs) / 1000;
      var remaining = dur - target;
      this.loopLevel = remaining <= loopOutSec ? smoothstep(clamp01(remaining / loopOutSec)) : 1;
    } else {
      this.loopLevel = 1;
    }

    this._applyVolume();
    this._emitTick(now, target, dur);
    this._emit("seek", this.snapshot());
    return true;
  };

  PedroAudioController.prototype.seekBy = function (deltaSeconds) {
    var dur = this.getDuration();
    var current = this.getCurrentTime();
    return this.seek(clamp(current + (Number(deltaSeconds) || 0), 0, dur));
  };

  PedroAudioController.prototype.setVolume = function (value) {
    if (this._destroyed) return;
    var next = clamp01(value);

    this.volume = next;
    if (next > 0.001) {
      this._lastNonZeroVolume = next;
      if (this.muted) this.muted = false;
    }

    this._applyVolume();
    this._savePrefs();
    this._emit("volumechange", this.snapshot());
  };

  PedroAudioController.prototype.toggleMute = function () {
    if (this._destroyed) return;
    var effective = this.getEffectiveVolume();

    if (effective <= 0.001) {
      this.muted = false;
      if (this.volume <= 0.001) {
        this.volume = this._lastNonZeroVolume > 0.001 ? this._lastNonZeroVolume : SETTINGS.defaultVolume;
      }
    } else {
      if (!this.muted && this.volume > 0.001) this._lastNonZeroVolume = this.volume;
      this.muted = !this.muted;
    }

    this._applyVolume();
    this._savePrefs();
    this._emit("volumechange", this.snapshot());
  };

  /* ------------------------------------------------------------------------
     Web Audio fallback (somente se audio.volume for somente leitura)
     ------------------------------------------------------------------------ */

  PedroAudioController.prototype._initWebAudioFallback = function () {
    if (this._fallbackGain) return true;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;

      var ctx = new Ctx();
      var source = ctx.createMediaElementSource(this.audio);
      var gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain);
      gain.connect(ctx.destination);

      this._audioCtx = ctx;
      this._fallbackGain = gain;

      try { this.audio.volume = 1; } catch (err) { /* ignora */ }
      return true;
    } catch (err) {
      this._audioCtx = null;
      this._fallbackGain = null;
      return false;
    }
  };

  /* ------------------------------------------------------------------------
     Eventos nativos do elemento de áudio
     ------------------------------------------------------------------------ */

  PedroAudioController.prototype._handleMediaError = function () {
    if (this._destroyed) return;
    this._playToken++;
    this._stopAtSilence();
    var code = this.audio.error && this.audio.error.code ? this.audio.error.code : 0;
    this._setState("error", { source: this._source, reason: "media-" + code });
  };

  PedroAudioController.prototype._handleNativePause = function () {
    if (this._destroyed) return;
    // Pausas pedidas por nós acontecem nos estados "pausing", "paused" ou "loading".
    if (this.state !== "playing") return;

    // Pausa inesperada (ex.: tecla de mídia, outro player, interrupção do sistema).
    this._playToken++;
    this.fadeLevel = 0;
    this._fadeFrom = 0;
    this._fadeToTarget = null;
    this._fadeDur = 0;
    this.loopLevel = 1;
    this._loopFadeStart = null;
    this._applyVolume();
    this._setState("paused", { source: "native", reason: "interrupted" });
  };

  PedroAudioController.prototype._handleEnded = function () {
    if (this._destroyed) return;
    if (this.state !== "playing") return;

    // Fallback raro: se o loop nativo não reiniciar, reiniciamos com fade-in.
    try { this.audio.currentTime = 0; } catch (err) { /* ignora */ }
    this.loopLevel = 0;
    this._loopFadeStart = this._now();
    this._loopElapsed = 0;
    this._lastTime = 0;

    try {
      var p = this.audio.play();
      if (p && typeof p.catch === "function") p.catch(function () {});
    } catch (err) { /* o próximo tick tentará manter o estado */ }

    this._ensureLoop();
  };

  PedroAudioController.prototype._handleMetadata = function () {
    if (this._destroyed || this.state === "error") return;
    this._hasMetadata = true;
    this._emit("meta", this.snapshot());
  };

  /* ------------------------------------------------------------------------
     Media Session (opcional e tolerante a falhas)
     ------------------------------------------------------------------------ */

  PedroAudioController.prototype._assetUrl = function (relativePath) {
    try {
      return new URL(relativePath, document.baseURI).href;
    } catch (err) {
      return relativePath;
    }
  };

  PedroAudioController.prototype._setupMediaSession = function () {
    if (!("mediaSession" in navigator)) return;
    var self = this;

    try {
      var ms = navigator.mediaSession;

      if (!this._mediaSessionReady) {
        if (typeof window.MediaMetadata === "function") {
          ms.metadata = new window.MediaMetadata({
            title: TRACK.title || "Poster Boy",
            artist: TRACK.artist || "2hollis",
            album: "arquivo pessoal — vol. 01",
            artwork: [
              { src: this._assetUrl("assets/images/poster-boy-512.png"), sizes: "512x512", type: "image/png" },
              { src: this._assetUrl("assets/images/poster-boy.svg"), sizes: "any", type: "image/svg+xml" }
            ]
          });
        }

        var setHandler = function (action, handler) {
          try { ms.setActionHandler(action, handler); } catch (err) { /* ação não suportada */ }
        };

        setHandler("play", function () { self.play({ source: "media-session" }); });
        setHandler("pause", function () { self.pause(); });
        setHandler("stop", function () { self.pause(); });
        setHandler("seekbackward", function (details) {
          var offset = details && typeof details.seekOffset === "number" ? details.seekOffset : self._ms("seekStepSeconds", SETTINGS.seekStepSeconds);
          self.seekBy(-offset);
        });
        setHandler("seekforward", function (details) {
          var offset = details && typeof details.seekOffset === "number" ? details.seekOffset : self._ms("seekStepSeconds", SETTINGS.seekStepSeconds);
          self.seekBy(offset);
        });
        setHandler("seekto", function (details) {
          if (details && typeof details.seekTime === "number") self.seek(details.seekTime);
        });

        this._mediaSessionReady = true;
      }
    } catch (err) { /* Media Session é um extra */ }
  };

  PedroAudioController.prototype._updateMediaSessionState = function () {
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.playbackState = this.state === "playing" ? "playing" : "paused";
    } catch (err) { /* ignora */ }
  };

  PedroAudioController.prototype._updateMediaSessionPosition = function (now, t, dur) {
    if (!this._mediaSessionReady || !("mediaSession" in navigator)) return;
    if (now - this._lastPositionUpdate < 1000) return;
    this._lastPositionUpdate = now;

    try {
      var ms = navigator.mediaSession;
      if (typeof ms.setPositionState === "function" && dur && isFinite(dur) && dur > 0) {
        ms.setPositionState({
          duration: dur,
          playbackRate: this.audio.playbackRate || 1,
          position: clamp(t, 0, dur)
        });
      }
    } catch (err) { /* ignora */ }
  };

  /* ------------------------------------------------------------------------
     Limpeza
     ------------------------------------------------------------------------ */

  PedroAudioController.prototype.destroy = function () {
    this._destroyed = true;
    this._playToken++;
    if (this._raf != null) {
      window.cancelAnimationFrame(this._raf);
      this._raf = null;
    }

    this.audio.removeEventListener("error", this._onError);
    this.audio.removeEventListener("pause", this._onPause);
    this.audio.removeEventListener("ended", this._onEnded);
    this.audio.removeEventListener("loadedmetadata", this._onMeta);
    this.audio.removeEventListener("durationchange", this._onMeta);

    try { this.audio.pause(); } catch (err) { /* ignora */ }
    try { if (this._audioCtx && this._audioCtx.close) this._audioCtx.close(); } catch (err2) { /* ignora */ }

    this._listeners = {};
  };

  /* API global */
  window.PedroAudioController = PedroAudioController;
  window.PedroAudio = {
    create: function (audio, options) { return new PedroAudioController(audio, options); },
    formatTime: function (seconds) {
      var total = Math.max(0, Math.floor(Number(seconds) || 0));
      var m = Math.floor(total / 60);
      var s = total % 60;
      return m + ":" + (s < 10 ? "0" : "") + s;
    }
  };
})();
