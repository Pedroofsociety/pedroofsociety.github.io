# Testes — Pedro, arquivo pessoal

Verificação executada em **16/12/2026** com Node.js 24, Puppeteer 25 e Chrome 157 headless, contra um servidor estático local com suporte a `Range` e também por `file://`. Os scripts de teste dependem de Puppeteer/Chrome e ficaram fora da pasta distribuída; este documento resume o que foi verificado e o resultado.

## Resultado geral

| Suíte | Foco | Resultado |
| --- | --- | --- |
| Núcleo do player | Estados, fades, pausa/retomada, seek, volume, loop, persistência | **40/40** |
| Autoplay bloqueado | Política restritiva, prompt, início manual por todas as superfícies | **18/18** |
| Site, interações e acessibilidade | Estrutura, ARIA, abas, bichos, tilt, hero, rolagem, menu mobile, erro, reduced motion, no-JS, `file://` | **56/56** |
| Layout responsivo | 11 viewports, overflow, menubar, player, rodapé, hero compacto e prompt bloqueado | **107/107** |
| Verificação do ZIP | Integridade, checksums, execução por `file://` e HTTP após extrair | **12/12** |

Total: **233 verificações automatizadas**, todas aprovadas, sem erros ou avisos no console.

## 1. Núcleo do player (40 verificações)

- Carregamento: `window.PEDRO.ready`, `html.is-loaded`, reprodução automática com `loop`.
- Volume padrão `0.55`, botão de mudo, sliders de progresso e volume com rótulos em português.
- 128 barras de forma de onda nas duas camadas (base e preenchida).
- Fade-in inicial suave (~1,7 s), com avanço por tempo acumulado de quadro (sem saltos de volume quando a thread principal trava).
- Pausa: estado `pausing` com fade-out (~420 ms) antes de pausar de fato; botões e ícones sincronizados.
- Retomada: fade-in (~850 ms) e tempo voltando a correr.
- Volume: teclado (setas, Home/End), arraste, mudo, zero e restauração; persistência em `localStorage` (`pedro.audio.v1`) após recarregar.
- Busca: clique no player, clique na forma de onda, teclado (setas, PageUp/PageDown, Home/End) e arraste com pré-visualização.
- Loop: fade-out nos últimos ~1,1 s, troca de volta sem pausa audível e fade-in (~900 ms).
- Interrupção externa (pausa nativa) sincroniza o estado da interface.
- Zero erros de página, zero erros de console e zero requisições externas.

## 2. Autoplay bloqueado (18 verificações)

Executado com a política de autoplay restritiva do Chromium (sem ativação prévia de usuário).

- O bloqueio vira o estado `blocked` sem erros; áudio permanece pausado, com volume 0.
- Prompt `#listen-prompt` aparece opaco, clicável e com rótulo acessível; anúncio para leitor de tela.
- Textos do player e do cartão explicam o estado (“toque para ativar o som”, “Ativar o som e ouvir Poster Boy”).
- Prompt cabe na tela no desktop e no mobile (390×844), abaixo da menubar.
- Início manual testado por: clique no prompt, botão de play do player, botão do cartão da trilha, superfície do player (título) e superfície do cartão.
- Clique nos controles (ex.: botão de mudo) **não** inicia a música por engano.
- Fade-in do prompt em ~1 s, suave; após iniciar, volume vai a `0.55` e o prompt some.
- Recarregar volta ao estado bloqueado; sem erros ou avisos no console em todo o fluxo.

## 3. Site, interações e acessibilidade (56 verificações)

- Sem IDs duplicados; referências `aria-controls`, `aria-labelledby`, `aria-describedby`, `for` e âncoras internas válidas.
- Um `main`, um `h1` (“Pedro”), navegação e rodapé; `lang="pt-BR"`, viewport, descrição e link para pular ao conteúdo.
- Botões com nome acessível, imagens com `alt`, três sliders ARIA completos.
- Texto de apresentação preservado exatamente como fornecido (três parágrafos).
- Nenhum recurso externo no HTML; um único `<audio>`.
- Relógio local no formato HH:MM sincronizado entre menubar e menu mobile.
- Revelação ao rolar: conteúdo distante começa oculto; seções e cartões aparecem ao entrar na tela.
- Abas de linguagens: Luau inicia selecionada; clique e teclado (setas com retorno circular, Home, End) trocam painel, arquivo, selo e indicador deslizante; anúncio para leitor de tela.
- Bichos: pupilas seguem o ponteiro; clique dispara carinho, cria 7 corações e limpa tudo depois.
- Tilt 3D e luz de acompanhamento nos cartões; retorno suave ao repouso.
- Animações ambientes ativas (vinil, selo, orbes, estrela).
- Navegação: indicador acompanha rolagem e hover, link ativo com `aria-current`, progresso de rolagem e atalhos do hero somem ao rolar.
- Hero: letras reagem à proximidade do ponteiro, disco faz paralaxe e tudo zera ao sair.
- Menu mobile (`<dialog>`): abre, prende foco, fecha por link, Esc e clique fora, devolvendo o foco.
- Erro de áudio (MP3 respondido com 404): estado `error`, controles desabilitados, texto “som indisponível”, prompt oculto; abas e bichos continuam funcionando; nenhuma exceção não tratada.
- `prefers-reduced-motion`: conteúdo visível de imediato, animações decorativas desligadas, âncoras saltam direto, áudio continua tocando.
- Sem JavaScript: conteúdo visível, aviso `<noscript>` exibido, player estático presente, relógio em `--:--`.
- `file://`: carrega com fontes locais, toca, busca na faixa funciona, somente requisições locais, sem erros.
- Página completa sem erros/avisos no console e sem requisições externas.

## 4. Layout responsivo (107 verificações)

Viewports testados: **1920×1080, 1440×900, 1280×800, 1024×768, 768×1024, 390×844, 360×740, 320×568, 844×390, 667×375 e 568×320**.

Para cada viewport (com áudio tocando):

- Zero overflow horizontal ao longo de toda a rolagem.
- Menubar dentro da tela; player dentro da tela (356px no canto direito acima de 760px; largura total com margens de 10px até 760px).
- Rodapé: linha de créditos sempre acima do player no fim da página (folga de 36–60px nos viewports medidos).
- Título PEDRO dentro da tela, com fonte mínima de 80px e texto “PEDRO”.
- Chamada de rolagem e legenda visíveis (ou ocultas de propósito no modo compacto de telas baixas).
- Janela “Sobre” dentro da largura.
- Em telas com até 480px de altura (celulares deitados), o hero vira capa compacta e o título/legenda não cruzam o player; em 568×320 e 667×375 só o título e o disco ficam visíveis.
- Sem erros ou avisos no console.

Prompt bloqueado (política restritiva) em 8 tamanhos (1024, 768, 390, 360, 320, 844×390, 667×375 e 568×320): aparece abaixo da menubar, cabe na tela, sem texto cortado, player dentro da tela, zero overflow e zero erros.

### Revisão visual (screenshots)

Capturas revisadas em 1440×900, 1024×768, 768×1024, 390×844, 360×740, 320×568 e 844×390 (hero, sobre, gostos, bichos, anime, trilha, rodapé, menu mobile, prompt bloqueado, estado de erro e sem JavaScript). Ajustes feitos após a revisão:

- Em telas baixas/deitadas, o hero passa a ser uma capa compacta (título e legenda reposicionados para não ficarem atrás do player).
- Entre 761px e 980px, o atalho “01 Sobre mim” é ocultado e a chamada de rolagem não quebra mais em duas linhas.
- Rodapé com mais folga acima do player.

## 5. ZIP entregue

- `pedro-portfolio.zip` criado com compressão máxima; integridade verificada (`testzip`).
- Extração em pasta temporária limpa: os 26 arquivos extraídos têm os mesmos tamanhos e checksums SHA-256 da pasta `pedro/`; todas as entradas ficam sob `pedro/`.
- Cópia extraída testada por `file://` e por HTTP com `Range` (6 verificações em cada modo, 12 no total): carrega com fontes locais e imagens OK, 128 barras de forma de onda, áudio toca com volume `0.55` e duração `2:01`, busca na faixa, pausa e retomada com fade, somente requisições locais, zero erros ou avisos no console.
- `assets/audio/poster-boy.mp3` byte a byte idêntico ao arquivo fornecido (SHA-256 `bc0773e9df84849b5723f140881bd0b3cddd59765822bd8ced59905d752a3bd2`, 4.850.416 bytes).

## Observações

- **Autoplay:** depende da política de cada navegador. Quando permitido (ou após interação), a música entra com fade; quando bloqueado, o prompt resolve. Ambos os caminhos foram testados.
- **Headless lento:** no Chrome headless a thread principal chega a travar ~1 s no carregamento inicial; os fades usam tempo acumulado de quadro para continuar suaves, e os testes aceitam durações um pouco maiores em relógio de parede.
- **`file://`:** validado no Chrome. A busca na faixa por `file://` pode variar em outros navegadores; via servidor local o suporte a `Range` é o recomendado.
- **Navegadores:** testes automatizados em Chromium 157. Firefox e Safari não foram testados automaticamente; o CSS usa prefixos `-webkit-` e degradação suave para recursos mais novos.
- **Áudio:** “Poster Boy” (2hollis) é obra de terceiros, incluída sem alterações conforme solicitado; ao publicar, avalie licença e direitos de uso.

## Atualização — tela de entrada (gate de som)

Depois da publicação no GitHub Pages (https://pedroofsociety.github.io/), foi adicionada a tela de entrada: o site abre coberto por um painel de vidro com um único botão **“Descobrir”** sobre o blur; o clique (a ativação exigida pelos navegadores) dissolve a tela e começa a música com fade-in de ~1,5 s. Verificado localmente e no site publicado:

- Gate aparece ao abrir, com rolagem travada, foco no botão e silêncio total (sem prompt).
- “Entrar e ouvir”: fade monótono até o volume `0.55`, gate some e a rolagem destrava.
- Clique no fundo da tela também entra com som.
- Botão único “Descobrir” — sem opção de entrar sem som; o clique no fundo da tela também entra.
- Teclado (Enter no botão focado) funciona; foco (Tab) preso no botão do gate.
- Trilha animada: tocando, as barras da waveform pulsam em onda (`wavePulse`, com atraso por barra), o playhead brilha (`playheadGlow`), a capa recebe varredura de luz (`coverSheen`) e o cartão respira em brilho (`trackGlow`); pausando, tudo para.
- `prefers-reduced-motion`: gate sai rápido e a música toca.
- Mobile (390×844): painel e botão dentro da tela; toque funciona.
- Sem JavaScript: o gate não aparece e o conteúdo fica visível.
- Política de autoplay restritiva: o clique do gate libera a música mesmo com autoplay proibido.

Resultado: **17/17** verificações locais + reconferência ao vivo no endereço publicado (clique → `playing`, fade até `0.55`, zero requisições externas e zero erros). Com `gate.enabled: false` em `js/config.js`, volta o comportamento anterior (autoplay ao carregar, com o prompt como reserva).

## Atualização — remoção do cartão de anime, rolagem suave e fluidez

A pedido do autor: o cartão de anime (Edgerunners) foi removido da seção Gostos (HTML e CSS); o texto de apresentação no Sobre continua mencionando o anime, como enviado originalmente. Na mesma rodada:

- **Rolagem suave por roda:** com mouse/trackpad, o `wheel` é interpolado com lerp (`wheelLerp`, padrão `0.16`) sobre o scroll real da página — gradual e constante, sem trocar o scroll nativo por transformações. Teclado, âncoras e barra de rolagem cancelam e ressincronizam normalmente; não atua em telas de toque, com `prefers-reduced-motion`, com o gate aberto ou com o menu mobile aberto. Desligável com `smoothWheel: false` em `js/config.js`. `overscroll-behavior-y: none` evita o bounce no fim da página.
- **Fluidez geral:** entradas da página e revelações ao rolar um pouco mais longas e suaves (letras do hero com cascata maior, revelações com mais deslocamento e blur), paralaxe do disco mais lenta (`0.8s`), tilt dos cartões mais macio (`cardTiltLerp` `0.09`) e saída do gate em `0.8s`.

Verificado localmente **11/11** (cartão ausente, grade com 2 cartões nos dois layouts, roda gradual até o alvo, Home/âncoras exatos, reduced motion e mobile sem overflow, zero erros) + suíte do gate reexecutada: **17/17**. Reconferência ao vivo após o deploy.

## Atualização — avatar no lugar do selo e textos do Sobre

- O selo giratório com a letra “P” da janela Sobre foi removido (HTML e CSS) e substituído por um avatar circular (`assets/images/avatar.jpg`, recorte 720×720 da imagem enviada pelo autor), com anel de luz girando, leve flutuação e legenda “eu, em versão anime.”
- Textos da seção Sobre reescritos a pedido: título “Prazer, Pedro.” e lead “Um retrato falado em três parágrafos — do jeito que eu contaria pra alguém que acabou de chegar.” (removidos “Sem roteiro, sem formalidade.” e “Só algumas linhas sobre quem está do outro lado da tela.”)

Verificado localmente e ao vivo: **6/6** (selo ausente, avatar carregado em círculo 150px/84px, textos novos, textos antigos fora da página, gate e áudio intactos, zero erros).

## Atualização — varredura "menos IA": fora disco, selos e frases feitas

A pedido do autor: removidos o disco de vinil atrás do PEDRO (com halo e adesivo "lado A"), a fileira de metadados e a tagline do hero, o selo com a letra "P" do gate, a legenda sob o avatar ("eu, em versão anime."), os microtextos decorativos ("somente leitura", "em loop", "provavelmente pensando em algum projeto"), o kicker "lado A" da trilha e o eyebrow "Coordenadas" (agora "Gostos"). Texto do botão de rolagem simplificado ("role para baixo") e frase do rodapé simplificada ("Feito por Pedro."). O hero ficou só com o título gigante, as letras continuam reagindo ao cursor e o parallax do disco saiu do JS junto.

Verificado localmente e ao vivo: **5/5** (disco/sticker/tagline/meta/selos ausentes do DOM, PEDRO centralizado e visível, gate com botão único "Descobrir" abrindo com música, avatar sem legenda, zero erros) + gate revalidado **17/17**.

## Atualização — efeitos ambientes no hero

Sem o disco, o hero ficou um vazio preto; foram adicionados efeitos simples e discretos (sem elementos novos de conteúdo): brilho radial pulsante atrás do título (`.hero__center::before`, `corePulse`), anel de luz finíssimo girando devagar (`coreRingSpin`), poeira de estrelas cintilante sobre as seções (`.ambient__stars`, `starsPulse`), orbes de deriva reforçados e grão um pouco mais presente. Todos param com `prefers-reduced-motion` e em aba oculta.

Verificado localmente e ao vivo: **3/3** (animações `starsPulse`/`corePulse` ativas, título protagonista, zero erros) + capturas do hero e do Sobre revisadas.

## Atualização — ajustes finos: fora o pill do hero e a descrição do gate

- Removido o botão “01 Sobre mim” do canto inferior do hero (HTML e CSS); resta apenas o atalho “role para baixo”.
- Removida a linha “Ao entrar, Poster Boy começa a tocar.” da tela de entrada; o painel ganhou mais respiro no topo (`padding-top` maior), descendo o “Bem-vindo ao arquivo pessoal de” e o “Pedro”.

Verificado localmente e ao vivo (pill e descrição ausentes do DOM, `playing` após “Descobrir”, padding superior do painel aplicado, zero erros) + capturas do gate e do hero revisadas.
