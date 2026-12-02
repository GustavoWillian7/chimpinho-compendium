# Spec de medidas (Fase 1)

Data: 2026-12-02. Base: referências em 1920×1080. **Status: aprovada pelo dono (2026-12-02).**

## Cores (mediana de pixels amostrados por script)
| Uso | Referência | Proposta | Token hoje |
|---|---|---|---|
| Painel do menu | `#b90707` a `#c50b0c` | `#c00809` | `--color-red` `#b60616` |
| Arco de foco da roda | `#c30303` | usar o mesmo vermelho | idem |
| Fundo do detalhe | `#030303` | manter | `--color-black` `#020300` |
| Painel do índice | `#19120e` | `#19130f` | `--color-panel` `#0d0d0c` |
| Linha do índice | `#2b2824` a `#2d2a26` | `#2c2925` | novo `--color-row` |
| Fatia da roda | `#111111` | `#111111` | novo `--color-slice` |
| Quadro do resumo | `#191919` | `#191919` | novo `--color-card` |
| Progresso cheio / vazio | `#e3e3e3` / `#272727` | iguais | novos |

Contraste: o vermelho continua só em texto grande, ícones e fundos (regra 3 de `ui.md`). Validar cada par na Fase 2.

## Fontes (amostras comparadas a olho; todas OFL, via `@fontsource`)
| Papel | Testadas | Proposta |
|---|---|---|
| Títulos western (índice, detalhe) | Rye, Smokum, Graduate, Zilla Slab 700, Arvo 700, Sancreek | **Sancreek** |
| Menu | Anton, Staatliches, Protest Strike, Londrina Solid | **manter Anton** (nenhuma tem o recorte; simular com recuo e leve rotação) |
| Listas, rótulos e texto | Roboto Slab, Zilla Slab, Arvo, Bitter | **Zilla Slab** |

Editor de notas: mantém a fonte atual, para a leitura não mudar sem pedido.

## Posições e tamanhos (lidos visualmente, aproximação de ±5 px)
**Menu:** painel de x=0 até ~290 no topo e ~610 na base (borda diagonal irregular). Emblema ~150×210 centrado em x=165, topo y=38. Itens: passo 51 px, maiúsculas de ~40 px de altura, x entre 100 e 145, primeiro em y=600.

**Índice:** painel x 65–560, y 30–1045. Moldura do título 425×100 em (100, 58). Linhas de x 97 a 528, passo 54 px, primeira centrada em y=269; ícone ~22 px; texto ~22 px.

**Tópico:** margens laterais 98 px. Título ~36 px em y=78. Linhas divisórias em y=122 e y=957. Coluna esquerda 428 px; direita começa em x=798 (largura 1025). Quadro do ícone 428×235. Barra de 6 px em y=382. Tabela com passo de 42 px, texto ~22 px.

**Roda:** centro (960, 585). Raio externo ~340, interno ~212, disco central ~190. 8 fatias de 45° com vão de ~4°; o app tem 5 opções, então 5 fatias de 72°. Arco de foco ~12 px na borda externa. Faixa superior ~310×65 em y=150.

## Efeitos
Fundo da roda sem cor, desfocado e escurecido (`backdrop-filter`). Bordas irregulares por filtro SVG (`feTurbulence` + `feDisplacementMap`). Grão e vinheta só com gradientes e SVG, sem imagens do jogo.

## Responsivo
Valores valem para 1920 px; escalam com `clamp()`. Em 360 px não há referência: manter alvos de toque ≥ 44 px.
