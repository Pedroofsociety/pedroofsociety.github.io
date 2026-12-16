# Fontes

Todas as fontes do site estão nesta pasta, no formato WOFF2, e são carregadas
localmente pelas regras `@font-face` de `css/base.css`. O site não faz nenhuma
requisição a provedores externos (Google Fonts, CDNs etc.) e funciona offline.

| Arquivo | Família | Uso no site | Licença |
| --- | --- | --- | --- |
| `InstrumentSerif-Regular.woff2` | Instrument Serif (400) | Título gigante **PEDRO**, títulos de seção e destaques | SIL Open Font License 1.1 — `OFL-InstrumentSerif.txt` |
| `InstrumentSerif-Italic.woff2` | Instrument Serif Itálica (400) | Ênfases em itálico ("algum ruído de fundo", "Edgerunners") | SIL Open Font License 1.1 — `OFL-InstrumentSerif.txt` |
| `Manrope-Variable.woff2` | Manrope (variável, 200–800) | Textos corridos, interface, botões | SIL Open Font License 1.1 — `OFL-Manrope.txt` |
| `JetBrainsMono-Variable.woff2` | JetBrains Mono (variável, 100–800) | Rótulos, relógio, trechos de código | SIL Open Font License 1.1 — `OFL-JetBrainsMono.txt` |

Os textos completos das licenças estão nos arquivos `OFL-*.txt` desta pasta.
As licenças permitem usar, estudar, modificar e redistribuir as fontes, inclusive
dentro de um site, desde que os avisos de copyright e licença sejam mantidos.

## Como trocar ou adicionar uma fonte

1. Coloque o arquivo `.woff2` (e a licença correspondente) nesta pasta.
2. Em `css/base.css`, duplique um bloco `@font-face` e ajuste `font-family`,
   `src: url("../assets/fonts/ARQUIVO.woff2") format("woff2")`, `font-weight`,
   `font-style` e `font-display: swap`.
3. Ajuste os apelidos em `:root` (`--font-serif`, `--font-sans`, `--font-mono`)
   ou use o novo nome diretamente nos seletores desejados.

Mantenha os arquivos com nomes sem acentos e sem espaços para evitar problemas
em servidores mais simples. O carregamento é feito com `font-display: swap`:
o texto aparece imediatamente com a fonte alternativa e troca quando a local
termina de carregar.
