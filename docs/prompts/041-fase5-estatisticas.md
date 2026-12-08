# 041 — Fase 5: estatísticas

Data: 2026-12-08

## Objetivo
Mostrar como está o estudo (revisões, acerto, tempo, sequência, previsão) e o tamanho do acervo.

## Decisões (do dono, 2026-12-08, todas as recomendadas)
- **Conteúdo:** estudo + acervo.
- **Lugar:** quinto card "Estatísticas" no hub Progresso, abrindo `/stats`. O menu não muda.
- **Visual:** números em destaque, gráficos de barras e calendário do ano, desenhados no próprio app, sem biblioteca.
- **Filtros:** período (7 dias, 30 dias, 1 ano) e deck (todos ou um). Os filtros ficam na URL (`?days=`, `?deck=`).

## Implementação
- **Backend** (`modules/stats/`): `GET /api/v1/stats?days=7|30|365&deckId=`. Sem gravar nada novo: usa os eventos `card_reviewed` (nota, tempo) e `checklist_completed` e as tabelas de cartões e itens.
  - `compute.ts` (função pura) calcula:
    - totais do período: revisões, acerto (revisões sem "Errei"; `null` sem revisões), tempo, dias estudados, checklists concluídas;
    - sequência atual (vale até ontem) e recorde;
    - revisões por dia;
    - calendário de 365 dias;
    - previsão de 14 dias (atrasados contam hoje; novos ficam de fora);
    - cartões por estágio: novo, aprendendo (inclui reaprendendo), jovem e maduro (intervalo ≥ 21 dias).
  - Tudo pelo **dia de estudo** do usuário (vira às 04:00 no fuso salvo).
  - As revisões do modo de teste **contam**: elas aconteceram e mudaram os cartões.
  - Deck inexistente responde 404; período fora da lista, 400.
- **Frontend** (`features/stats/`):
  - Página carregada sob demanda (9 kB).
  - Números em destaque (revisões, acerto, tempo, sequência com recorde).
  - Barras de revisões: por dia, ou por semana no período de 1 ano (semanas contadas a partir de hoje).
  - Barras da previsão, calendário do ano, barras horizontais por estágio e números do acervo.
  - Gráficos com uma cor só: vermelho, com a barra de hoje em amarelo. O calendário usa uma escala que clareia com a quantidade (cinza → vermelho escuro → amarelo).
  - Dica ao passar o mouse ou tocar, e uma tabela ("Ver como tabela") para leitores de tela.
- Script de capturas (`npm run screenshot`): ganhou as telas `estatisticas` e `estatisticas-ano` (página inteira), com cartas revisadas no servidor de demonstração.

## Resultado (2026-12-08)
- Backend: **151 testes passando** (`stats.spec.ts`: datas, sequência, estágios, dia de estudo às 04:00, acerto nulo, previsão, rota com filtro por deck, validação, sessão). Typecheck ok; `npx vercel build --prod` ok.
- Frontend: **142 testes passando** (`StatsPage.test.tsx`). Typecheck, lint e build ok.
- **Visto em captura** (servidor de demonstração, desktop 1920 px e 360 px): layout, gráficos, calendário rolando até hoje no celular, nada cortado. Ajuste feito depois de ver: as semanas do período de 1 ano passaram a terminar hoje.

## Pendências
- Não conferido pelo dono no navegador, com dados reais de vários dias.
- As estatísticas não entram na cópia offline (sem conexão, a tela mostra o erro).
