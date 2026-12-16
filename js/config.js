/* Configuração central do site. Edite aqui textos de status, tempos e padrões. */
window.PEDRO_CONFIG = Object.freeze({
  track: Object.freeze({
    title: "Poster Boy",
    artist: "2hollis",
    fallbackDuration: 121.26
  }),

  audio: Object.freeze({
    defaultVolume: 0.55,
    autoplayDelayMs: 700,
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
  }),

  /* Tela de entrada: com enabled=true, o site abre com um botão "Descobrir"
     sobre o blur — o clique libera o áudio (autoplay) e a música entra com
     fade. Para desligar a tela e voltar ao autoplay direto, mude para false. */
  gate: Object.freeze({
    enabled: true
  }),

  motion: Object.freeze({
    heroTiltRadius: 250,
    tiltMaxPx: 12,
    tiltLiftPx: 7,
    tiltRotateDeg: 1.5,
    cardTiltLerp: 0.09,
    petLookRange: 3.2,
    smoothWheel: true,
    wheelLerp: 0.16
  }),

  messages: Object.freeze({
    idle: "trilha deste lugar",
    loading: "sintonizando…",
    blocked: "toque para ativar o som",
    playing: "tocando agora · em loop",
    pausing: "pausando…",
    paused: "em pausa — o som espera",
    error: "som indisponível"
  })
});
