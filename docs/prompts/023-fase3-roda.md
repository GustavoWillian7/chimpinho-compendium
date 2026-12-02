# 023 — Fase 3: roda de criação rápida

Data: 2026-12-02

## Decisões do dono
Cinco tipos (nota, deck, checklist, link, tópico); usa o tópico aberto e, fora dele, pergunta; botão flutuante e tecla N.

## Implementação
- `features/quick-create`: botão "＋" no canto e atalho `N` (ignorado ao digitar ou com outro modal aberto). Na roda, `1` a `5` escolhem; Esc fecha e devolve o foco.
- Depois de criar: abre o item (link abre o tópico; tópico abre a própria página).
- Escondido na tela de revisão.
- No lugar do toque longo previsto em `ui.md`, o celular usa o mesmo botão flutuante.

## Pendências
- Conferir no navegador, em especial no celular (posição do botão sobre o conteúdo e a barra de abas, agora com quatro abas).
- Item aberto (nota, deck) não pré-seleciona o próprio tópico: a lista começa no primeiro.
