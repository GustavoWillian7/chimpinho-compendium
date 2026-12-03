# 033 — Fase 4: perfil e XP

## Objetivo
Primeira parte da gamificação: patente, nível e barra de XP, calculados dos eventos de atividade.

## Decisões (do dono)
- 10 XP por carta revisada (qualquer nota), 30 XP por checklist completa, teto de 500 XP por dia de estudo.
- Cada checklist rende XP só uma vez por dia de estudo (contra farm).
- Do nível n para n+1: 100×n XP.
- Patente nova a cada 5 níveis: Forasteiro, Peão, Vaqueiro, Batedor, Pistoleiro, Xerife, Lenda.

## Resultado
- `GET /api/v1/progress` (módulo `progress`); nada guardado, sem migração. Regras em `rules.ts`.
- Página `/profile` e item "Perfil" no menu. Patentes futuras aparecem como "Desconhecida".
- O histórico já gravado conta.

## Pendências
- Conferir em 360 px (agora com 5 abas embaixo).
- Tela "Capítulo" ao subir de patente.
- `rdr2/red-dead-redemption-2-tutorial.jpg` mostra a ajuda "General", não a tela de nível descrita em `docs/references/README.md`.

## Tela de capítulo (2026-12-03)
- Abre ao subir de patente, conferido a cada troca de tela; "Ver capítulo" no Perfil reabre a atual.
- Última patente vista fica no navegador (`localStorage`): uma vez por aparelho.
- Fonte cursiva: Homemade Apple.
- Aprovada pelo dono (2026-12-03).
