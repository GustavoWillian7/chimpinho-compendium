# 034 — Fase 4: metas

## Objetivo
Metas do usuário dentro do Perfil, com andamento e medalhas.

## Decisões (do dono)
- Métricas: cartas revisadas, checklists completas e XP ganho.
- Até 3 objetivos (um por métrica); falta zero = ouro, um = prata, dois = bronze.
- Repete sempre; dia vira às 04:00, semana na segunda, mês no dia 1.

## Resultado
- Tabela `goals` (migração 0012, só acrescenta). Andamento calculado dos eventos, com o mesmo teto e a mesma regra de checklist do XP.
- `GET/POST /api/v1/goals`, `DELETE /api/v1/goals/:id`. Metas entram no backup JSON.
- A Vercel não migra: ligar o backend local (aplica no Neon) antes de publicar.

## Pendências
- Testado pelo dono e publicado (2026-12-03).
- Não há edição (apagar e criar de novo). Metas apagadas somem de vez.
- Histórico de medalhas de períodos passados fica para o Log.

## Modo de teste (temporário)
- "Iniciar teste" / "Descartar teste" no fim do Perfil; `POST`/`DELETE /api/v1/xp-test`.
- O estudado entre os dois deixa de contar para XP e metas. Nada é apagado; sem migração.
- Não desfaz o agendamento das cartas nem as marcações das checklists.
- Remover: `test-mode.ts`, as rotas e `TestMode.tsx`. Se houve descartes, manter o filtro, senão o XP de teste volta.
