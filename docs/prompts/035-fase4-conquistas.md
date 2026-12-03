# 035 — Fase 4: conquistas

## Objetivo
Conquistas fixas e do usuário, em grade de emblemas (referência `rdr2/RDR2_22.png`).

## Decisões (do dono, 2026-12-03)
- Fixas em degraus: cartas (10/100/500/1000), checklists (1/10/50/100), XP (500/2500/10000) e dias estudados (3/7/30/100, não precisam ser seguidos).
- Do usuário: automáticas (nome, métrica, alvo somado desde sempre).
- Página própria `/achievements`, aberta por um cartão no Perfil.

## Resultado
- Tabela `achievements` (migração 0013, só acrescenta). Desbloqueio calculado dos eventos; o modo de teste também vale aqui.
- `GET/POST /api/v1/achievements`, `DELETE /api/v1/achievements/:id`. As do usuário entram no backup JSON.
- Testes de backend e frontend, lint e build passaram.

## Pendências
- Tela vista pelo dono (2026-12-03). Criar, desbloquear, apagar e 360 px não foram confirmados.
- `npx vercel build --prod` passou.
- Não há edição. Como nada é guardado, não há data de desbloqueio (o Log pode derivá-la).
