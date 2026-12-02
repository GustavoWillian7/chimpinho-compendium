# Auditoria visual (Fase 0)

Data: 2026-12-02. Capturas: `npm run screenshot` (em `frontend/`), 1920×1080 e 360×800.
Comparação lado a lado, a olho. Medidas e cores exatas são da Fase 1.
Telas: menu (`pause-menu`), índice (`map-index`), tópico (`animal-info`), roda (`weapon-wheel`).

## Global (vale para todas)
| # | Diferença | Atual → Esperado | Prioridade |
|---|---|---|---|
| G1 | Superfícies lisas, bordas retas de 1px | blocos de tinta com borda irregular e textura de papel/pincel | Alta |
| G2 | Títulos em Anton condensada | serifa western (índice, detalhe) e letra de cartaz recortada (menu); testar 2–3 fontes livres para cada | Alta |
| G3 | Rótulos e texto em Source Sans 3 | serifa de máquina, como nas listas e descrições | Alta |
| G4 | Botões retangulares cheios ou contornados | texto em versalete, sem caixa pesada | Média |
| G5 | Ícones são caracteres (＋ ✎ ✕ ⇄ ★ ▤ ☑) | ícones próprios em SVG, traço de gravura | Média |
| G6 | Fundo preto chapado | preto com grão e vinheta | Baixa |

## Menu principal (`pause-menu`)
| # | Diferença | Atual → Esperado | Prioridade |
|---|---|---|---|
| M1 | Abas horizontais no topo | desktop: painel vermelho lateral com borda pincelada e itens empilhados | Alta |
| M2 | Selecionado em amarelo com sublinhado | item selecionado branco; demais pretos sobre o vermelho | Alta |
| M3 | Itens alinhados | itens grandes, com recuo irregular entre linhas | Média |
| M4 | Sem emblema | emblema próprio no topo do painel | Baixa |
| M5 | Sair como botão no canto | item da própria lista | Média |

## Índice de tópicos (`map-index`)
| # | Diferença | Atual → Esperado | Prioridade |
|---|---|---|---|
| I1 | Lista solta no centro | painel escuro de bordas irregulares | Alta |
| I2 | Título vermelho à esquerda | título branco centralizado em moldura ornamentada | Alta |
| I3 | Linhas sem separação visual | cada linha numa faixa escura, com ícone à esquerda | Alta |
| I4 | Três ações sempre visíveis por linha | linha limpa; ações no foco/hover (no celular, continuam visíveis) | Média |
| I5 | "Cartas para hoje" e favoritos como cartões | mesmo estilo de painel do índice | Média |

## Página do tópico (`animal-info`)
| # | Diferença | Atual → Esperado | Prioridade |
|---|---|---|---|
| T1 | Coluna única estreita | desktop: duas colunas (resumo à esquerda, itens à direita) | Alta |
| T2 | Título vermelho sem linha | título branco com linha divisória de ponta a ponta, e outra no rodapé | Alta |
| T3 | Sem painel de resumo | quadro com ícone, barra de progresso e tabela rótulo/valor | Alta |
| T4 | Quatro botões de criação no cabeçalho | ações discretas no rodapé | Média |

T3 precisa de dados que a página ainda não calcula (contagem por tipo é possível com o que já é carregado; percentual precisa de definição).

## Roda (`weapon-wheel`)
| # | Diferença | Atual → Esperado | Prioridade |
|---|---|---|---|
| R1 | Cinco círculos soltos | anel fatiado em SVG, com vãos entre fatias | Alta |
| R2 | Dentro de uma caixa com borda | roda solta sobre o fundo escurecido e sem cor | Alta |
| R3 | Centro vazio | disco central translúcido com nome e descrição da opção focada | Alta |
| R4 | Foco só muda a borda | arco vermelho na borda externa da fatia | Alta |
| R5 | Título grande "Criar" | faixa pequena acima da roda | Média |

## Problemas de usabilidade vistos nas capturas (celular)
- Nomes de itens cortados ("Dicio…", "Rotina de …"): as ações ocupam a linha.
- Botões de criação quebram em três linhas ao lado do título.

## Fora desta rodada
Login, nota, revisão, busca, lixeira e ajustes: herdam tokens e componentes novos.
