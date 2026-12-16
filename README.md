# Pedro — arquivo pessoal

Portfólio pessoal de página única, em português, com estética escura e minimalista inspirada no macOS: vidro fosco, tipografia grande e cromada, animações fluidas e um player de música integrado para **Poster Boy**, do **2hollis**.

O site é 100% estático e funciona **offline**: não há build, `npm install`, frameworks, CDNs nem requisições externas. Fontes, imagens, áudio, CSS e JavaScript estão todos nesta pasta.

---

## Como abrir

**Opção 1 — servidor local (recomendado):**

```bash
cd pedro
python -m http.server 8000
# abra http://localhost:8000
```

Qualquer servidor estático serve (`npx serve`, extensão Live Server do VS Code etc.). Servidores com suporte a requisições `Range` (como o `http.server` do Python) deixam a busca na faixa mais responsiva.

**Opção 2 — abrir direto o arquivo:**

Dê dois cliques em `index.html`. O site carrega normalmente por `file://` (fontes locais, imagens, animações e áudio funcionam). A busca na faixa também funciona, mas o comportamento de `Range` varia conforme o navegador; se quiser a experiência mais fluida, use a opção 1.

> Ao abrir, o site mostra uma **tela de entrada** com um único botão **“Descobrir”**: os navegadores exigem um clique/toque antes de liberar áudio, então é esse clique que faz a música começar (com fade-in) quando a tela se dissolve. Se essa tela for desativada (`gate.enabled: false` no `js/config.js`), volta o comportamento de tentar autoplay ao carregar — e, se o navegador bloquear, aparece o convite no topo (**“o som está esperando — ativar trilha”**) para iniciar com um clique/toque.

---

## Estrutura

```text
pedro/
├── index.html                  Marcação completa (conteúdo, seções, player, menu mobile)
├── README.md                   Este arquivo
├── TESTES.md                   Resumo dos testes automatizados e manuais
├── css/
│   ├── base.css                @font-face locais, tokens (:root), reset, tipografia, ambiente
│   ├── layout.css              Estrutura das seções, grades, rodapé e pontos de quebra responsivos
│   ├── components.css          Componentes: menubar, hero, cards, abas, bichos, anime, trilha, player, prompt, menu mobile
│   └── motion.css              Entradas, revelações ao rolar, tilt, parallax, prefers-reduced-motion
├── js/
│   ├── config.js               Configuração central (faixa, tempos do áudio, movimento, mensagens)
│   ├── waveform.js             Perfil de 128 barras da música (RMS)
│   ├── audio.js                Controlador de áudio (estados, fades, loop, volume, seek, Media Session)
│   ├── interactions.js         Relógio, rolagem, nav, menu mobile, reveals, tilt, bichos, abas, sliders
│   └── app.js                  Inicialização e ligação entre interface e controlador de áudio
└── assets/
    ├── audio/
    │   └── poster-boy.mp3      Faixa original fornecida (sem recodificação)
    ├── fonts/                  WOFF2 locais + licenças OFL + README próprio
    └── images/                 Capa (SVG/PNG), favicon, ícone Apple, textura de grão
```

---

## O que tem no site

1. **Hero (`#inicio`)** — palavra **PEDRO** gigante em prata/cromo com entrada animada letra a letra, disco de vinil girando ao fundo, orbes de luz, textura de grão e brilho que segue o ponteiro. As letras reagem à proximidade do cursor e o disco faz uma paralaxe suave.
2. **Sobre (`#sobre`)** — uma janela de vidro estilo macOS (`sobre-mim.txt`) com os três parágrafos de apresentação, selo giratório com a letra “P” e assinatura.
3. **Gostos (`#gostos`)** — grade bento com três cartões:
   - **Linguagens** — abas acessíveis Python / C++ / Luau (Luau é a padrão), com trecho de código, “selo” e indicador deslizante.
   - **Companhia** — cachorro e gato em SVG cujas pupilas seguem o ponteiro; clicar faz carinho e solta corações.
   - **Anime** — cena em preto e branco com lua cromada, skyline e o título *Edgerunners*.
4. **Trilha (`#trilha`)** — cartão “tocando agora” com capa, botão de ouvir/continuar, forma de onda interativa (128 barras) sincronizada com a música e tempo atual / duração.
5. **Rodapé (`#fim`)** — marca, frase de fechamento, **PEDRO** gigante recortado, créditos e botão de voltar ao topo.
6. **Player flutuante** — canto inferior direito no desktop, largura total no mobile: play/pause, nome e artista, barra de progresso clicável/arrastável, tempos, mudo, volume e selo de loop.
7. **Menu mobile** — `<dialog>` modal com navegação, status da trilha e relógio.

---

## Como editar

### Textos e conteúdo

Tudo fica em `index.html`, em português, com comentários separando as seções.

- **Apresentação:** procure `.about-copy`. Cada parágrafo é um `<p>`; o texto pode ser editado diretamente.
- **Títulos de seção, legendas e microtextos:** estão nos próprios elementos (procure por `section-head`, `eyebrow`, `hero__tagline`, `card__title` etc.).
- **Ano do rodapé:** `.footer__bottom` (`© 2026 Pedro`).
- **Metadados** (título da aba, descrição, Open Graph): `<head>` do `index.html`.

### Cores, vidro e tipografia

Os tokens ficam em `css/base.css`, dentro de `:root`:

| Token | Para que serve |
| --- | --- |
| `--bg`, `--bg-soft` | Fundo quase preto e variação suave |
| `--ink`, `--ink-soft`, `--muted`, `--faint` | Hierarquia de texto |
| `--line`, `--line-soft`, `--line-strong` | Bordas finas translúcidas |
| `--glass-fill`, `--glass-fill-strong`, `--glass-border`, `--glass-shadow`, `--glass-blur` | Superfícies de vidro fosco |
| `--chrome`, `--chrome-soft` | Gradientes prateados (título PEDRO e destaques) |
| `--radius-*`, `--nav-height`, `--player-width` | Geometria (largura do player flutuante: 356px) |
| `--ease-out`, `--ease-soft`, `--ease-spring` | Curvas de animação |

As fontes são declaradas no topo de `css/base.css` e usam os arquivos de `assets/fonts/`. Para trocar/adicionar fontes, veja `assets/fonts/README.md`.

### Layout e responsividade

- `css/layout.css` define a grade das seções, o rodapé e os breakpoints (1100, 980, 900, 860, 820, 760, 560, 380 px e ajuste para telas baixas).
- `css/components.css` tem os componentes e seus ajustes finos de tela pequena (player em largura total até 760px; abaixo de 350px o selo de loop e o equalizador do player somem para dar espaço).
- Em telas baixas (até 480px de altura, como celulares deitados), o hero vira uma capa compacta: o título se ajusta para não ficar atrás do player e os atalhos de rolagem saem de cena. Entre 761px e 980px de largura, o atalho “01 Sobre mim” é ocultado para a chamada de rolagem ficar em uma linha só.
- O rodapé reserva espaço inferior (`padding-bottom` do contêiner) para que os créditos nunca fiquem atrás do player.

### Seção Gostos

- **Abas de linguagens:** cada aba é um `<button role="tab">` com `id`, `aria-controls`, `data-lang`, `data-file` e o texto do “selo” em `data-badge` (atributo do próprio botão). O painel correspondente é `<div role="tabpanel" id="panel-…" hidden>` com um bloco `.code`. Para adicionar uma linguagem, duplique um botão e seu painel, aponte `aria-controls`/`aria-labelledby` e inclua o id da nova aba na lista `ORDER` em `js/interactions.js` (função das abas). O indicador deslizante se ajusta sozinho.
- **Bichos:** os desenhos estão em SVG inline no cartão `.pets-card` (`#pets`). As pupilas usam as classes `.eye--dog` / `.eye--cat` e a posição é controlada por `--ex` / `--ey`. Clicar em `#pets` dispara o carinho e cria 7 corações em `#pets-hearts` (removidos depois).
- **Anime:** arte em SVG/CSS dentro de `.anime-card`; o título “Edgerunners” é texto estilizado.

### Trilha, player e áudio

**Configuração central — `js/config.js`:**

- `track`: título, artista e duração de reserva (`121.26` s).
- `audio`: volume padrão (`0.55`), atraso do autoplay (`700 ms`), tempos de fade (incluindo `gateFadeInMs`, o fade de entrada pela tela inicial), passo de seek/volume e a chave de `localStorage` (`pedro.audio.v1`).
- `gate`: liga/desliga a tela de entrada (`enabled: true` por padrão). Com ela desligada, o site volta a tentar autoplay ao carregar.
- `messages`: textos de status por estado (`idle`, `loading`, `blocked`, `playing`, `pausing`, `paused`, `error`).
- `motion`: intensidade da reação das letras, tilt dos cartões e olhar dos bichos.

**Como o player se comporta:**

- **Tela de entrada (gate):** ao abrir, o site aparece coberto pela tela de entrada (`#gate`, `.gate__panel` em `index.html`/`css/components.css`). O botão único **“Descobrir”** (ou um clique no fundo) dissolve a tela, destrava a rolagem e começa a música com fade-in de `gateFadeInMs` (1500 ms) — o clique é a ativação que os navegadores exigem para liberar o áudio. Enquanto o gate está aberto, o autoplay agendado fica suspenso e a rolagem fica travada (`html.gate-open`); o foco de teclado fica preso no botão. Sem JavaScript, a tela nem aparece.
- **Trilha viva:** enquanto a música toca, a seção da trilha ganha vida — as barras da waveform pulsam em onda (cada barra com seu atraso `--i`), o playhead brilha em pulsos, a capa recebe uma varredura de luz, o equalizador acende e o cartão “respira” em brilho. Ao pausar, tudo para. As regras ficam em `css/components.css` (estados `html[data-audio-state="playing"]`) e os keyframes em `css/motion.css` (`wavePulse`, `playheadGlow`, `coverSheen`, `trackGlow`).
- **Sem o gate** (`gate.enabled: false`), ao carregar tenta tocar sozinho após `autoplayDelayMs`, com fade-in de `fadeInMs` (1700 ms). Se o navegador bloquear (`NotAllowedError`/`SecurityError`), o estado vira `blocked`: o áudio fica em silêncio, o prompt aparece e qualquer clique/toque no prompt, no play do player, no botão do cartão ou na superfície do player/cartão inicia a música com fade de `promptFadeInMs` (1000 ms).
- **Pausar:** fade-out de `420 ms` e só então o áudio pausa de verdade. **Retomar:** fade-in de `850 ms`.
- **Loop:** perto do fim (últimos `1100 ms`), o volume desce suavemente; ao recomeçar, sobe em `900 ms` sem pausa audível.
- **Volume e mudo:** alterações durante a reprodução são aplicadas suavemente; o volume escolhido (e o mudo) fica salvo em `localStorage` e é restaurado ao voltar.
- **Busca:** clique/arraste na barra do player ou na forma de onda do cartão; pelo teclado, setas ←/→ (5 s), PageUp/PageDown (10%), Home/End.
- **Erro** (arquivo ausente, formato inválido etc.): o estado vira `error`, os controles ficam desabilitados com o texto “som indisponível” e o restante do site continua funcionando normalmente.
- **Media Session:** título, artista, capa e comandos play/pause/seek são expostos aos controles do sistema quando o navegador suporta.

Os fades usam o volume nativo do elemento `<audio>` (com um ganho via Web Audio apenas como reserva, se o volume nativo não puder ser escrito). O avanço é calculado por tempo acumulado de quadro, então o fade continua suave mesmo se a aba ficar em segundo plano.

**Trocar a música:**

1. Substitua `assets/audio/poster-boy.mp3` pelo novo arquivo (de preferência MP3, para compatibilidade ampla).
2. Atualize título e artista em `index.html`: `#player-title`, `.player__artist`, `.track-card__name`, `.track-card__artist`, o menu mobile (`Poster Boy — 2hollis`), `aria-label`s dos botões, `<title>`/descrição se quiser, e `track` em `js/config.js`.
3. Atualize `fallbackDuration` em `js/config.js` e os textos estáticos de duração (`2:01`) em `index.html`; em execução, o site lê a duração real do arquivo.
4. Troque a capa em `assets/images/poster-boy.svg` (e `poster-boy-512.png`, usada na Media Session).
5. Regenere `js/waveform.js`: analise o novo áudio em RMS, normalize os valores para 0–1 e mantenha 128 números.

**Sobre o arquivo de áudio atual:**

- `assets/audio/poster-boy.mp3` é exatamente o arquivo fornecido, copiado byte a byte, **sem recodificação, corte ou redução de qualidade**.
- Tamanho: `4.850.416` bytes · Duração: `121,26 s` (2:01) · Estéreo · 44.100 Hz.
- SHA-256: `bc0773e9df84849b5723f140881bd0b3cddd59765822bd8ced59905d752a3bd2`.
- “Poster Boy” (2hollis) é obra de terceiros; o arquivo foi incluído conforme solicitado. Ao publicar o site publicamente, avalie com cuidado a licença e os direitos de uso da faixa.

### Imagens e ícones

- `assets/images/poster-boy.svg` — capa do player e do cartão da trilha (também usada em `player__art`, `track-card__cover` e favicon/apple-touch-icon derivados).
- `assets/images/poster-boy-512.png` — capa 512×512 para a Media Session.
- `assets/images/favicon.svg` e `apple-touch-icon.png` — ícone da aba e ícone 180×180 para iOS.
- `assets/images/grain.svg` — textura de grão sutil aplicada pelo CSS.

Para trocar o favicon, substitua os arquivos e mantenha os `<link rel="icon">` e `<link rel="apple-touch-icon">` no `<head>`.

### Animações e movimento

- `css/motion.css` concentra entradas, revelações ao rolar (`[data-reveal]` + `.is-visible`), tilt dos cartões, parallax e o bloco `prefers-reduced-motion`.
- `js/interactions.js` aplica os efeitos: relógio, barra de progresso de rolagem, indicador da navegação, menu mobile, `IntersectionObserver` para revelar elementos, brilho do ponteiro, letras do hero, tilt 3D, olhos dos bichos e abas.
- `js/config.js` → `motion` ajusta a intensidade (raio das letras, inclinação máxima, suavização etc.).
- Com **movimento reduzido** ativo no sistema, o conteúdo aparece de imediato, animações decorativas são desligadas e âncoras saltam direto para a seção.
- Sem JavaScript, as classes que escondem conteúdo só existem sob `.js`; um aviso `<noscript>` explica que o player precisa de JS. Se o JS falhar em até 4 s, o próprio `<head>` remove `.js` e libera o conteúdo.

---

## Acessibilidade

- HTML semântico: `header/nav`, `main`, `section` com títulos, `footer`, `aside` do player, um único `h1` (“Pedro” com `aria-label`).
- Link “Pular para o conteúdo”, foco visível (`:focus-visible`) e indicadores de foco nos controles.
- Abas com padrão ARIA completo (`tablist`, `tab`, `tabpanel`, `aria-selected`, `tabindex` móvel, setas/Home/End, foco acompanha a seleção).
- Sliders de progresso e volume com `role="slider"`, rótulo, mínimo/máximo/valor e `aria-valuetext` atualizado.
- Menu mobile em `<dialog>` modal nativo: foco preso pelo navegador, fecha com Esc ou clique fora, devolve o foco ao botão.
- Região `aria-live` (`#announcer`) anuncia mudanças de estado, seção, aba e carinho nos bichos.
- Todos os botões têm nome acessível; imagens decorativas usam `alt=""`.
- Respeita `prefers-reduced-motion` e `prefers-color-scheme` escuro por padrão (`color-scheme: dark`).

## Compatibilidade

Feito para navegadores modernos (últimas versões de Chrome/Edge, Firefox e Safari), em desktop e mobile. Usa recursos como `backdrop-filter` (com prefixo `-webkit-`), `overflow: clip`, `<dialog>`, `IntersectionObserver` e Media Session com degradação suave quando algum recurso não existe. O layout foi testado de 320px a 1920px de largura, incluindo orientação paisagem em celular.

## Testes

Veja `TESTES.md` para o resumo da matriz de testes executada (áudio, autoplay bloqueado, interações, acessibilidade, estados de erro, sem JavaScript, `file://` e layout responsivo).
