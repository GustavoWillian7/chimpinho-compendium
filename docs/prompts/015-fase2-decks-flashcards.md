# 015 — Fase 2: decks, flashcards, revisão e eventos de atividade

Data: 2026-12-01
Status: **decidido** (2026-12-01) — em implementação.

## Objetivo
Primeiro recorte da Fase 2: criar decks de flashcards dentro dos tópicos, revisar com repetição espaçada e **começar a registrar eventos de atividade**, para que o histórico da gamificação (Fase 4) já exista desde o início.

Tags/favoritos e checklists/links ficam para recortes seguintes da Fase 2.

## Escopo
**Dentro:**
- Deck = `item` com `type = 'flashcard_deck'` (mesma lista, ordem, mover e lixeira das notas).
- Tabela `cards` (frente, verso, estado do agendador).
- Sessão de revisão: cartas vencidas + novas do dia, com 4 notas de resposta.
- Tabela `activity_events`, gravada pelo backend a cada revisão.
- Frontend: deck na lista do tópico, página do deck (CRUD de cartas), sessão de revisão, contador "Cartas para hoje".

**Fora:** importar de Anki/CSV, cartas com imagem/áudio (dependem do R2), estatísticas (Fase 5), XP/metas/conquistas (Fase 4, calculados a partir dos eventos).

## Decisões propostas
1. **Algoritmo: FSRS** via `ts-fsrs` (MIT, mantido pelo grupo open-spaced-repetition, o mesmo do Anki). Fecha a regra 6 de `dados.md`. O SM-2 fica descartado: o FSRS agenda melhor com menos revisões e a lib já dá tudo pronto (estado, intervalos, prévia do próximo intervalo por botão).
2. **Respostas:** `Errei / Difícil / Bom / Fácil` (os 4 do FSRS), cada botão mostrando o próximo intervalo ("10 min", "3 d").
3. **Deck como item:** amplia o `CHECK` de `items.type` para `('note','flashcard_deck')` numa **migração nova** (regra 9). `content` do deck guarda a descrição opcional.
4. **Schema `cards`** (`backend/src/db/schema/cards.ts`):

   | Coluna | Tipo | Observação |
   |---|---|---|
   | `id`, `user_id`, `created_at`, `updated_at` | padrão | |
   | `deck_id` | uuid NOT NULL | FK `items.id` (deck), `onDelete: cascade` |
   | `front`, `back` | text NOT NULL | ver pergunta 2 |
   | `position` | text | ordem na lista do deck |
   | `state` | smallint | New/Learning/Review/Relearning (FSRS) |
   | `due_at` | timestamptz | próxima revisão |
   | `stability`, `difficulty` | real | FSRS |
   | `reps`, `lapses` | integer | |
   | `last_review_at` | timestamptz | |
   | `deleted_at` | timestamp | soft delete; cai junto com o deck |

   Índice `(user_id, due_at)` para "cartas para hoje".
5. **Schema `activity_events`** — só inserção, nunca alterado:

   | Coluna | Tipo | Observação |
   |---|---|---|
   | `id`, `user_id` | padrão | |
   | `type` | text | `card_reviewed` agora; depois `note_created`, `checklist_done`… |
   | `occurred_at` | timestamptz | momento do evento (servidor) |
   | `item_id`, `card_id` | uuid null | referência (sem cascade destrutivo: o histórico sobrevive ao apagar o card) |
   | `data` | jsonb | ex.: `{ rating, elapsedMs, stateBefore, interval }` |

   Índice `(user_id, occurred_at)`. Cada revisão grava o card e o evento **na mesma transação**.
6. **Tempo de estudo:** o cliente mede o tempo entre mostrar a carta e responder (`elapsedMs`, com teto de 60 s por carta para não contar a pausa do café). É a base de "tempo estudado" na Fase 4.
7. **Endpoints:**
   - `GET/POST /api/v1/items/:deckId/cards`, `PATCH/DELETE /api/v1/cards/:id`
   - `GET /api/v1/review/queue?deckId=&limit=` — vencidas + novas do dia (todas ou de um deck)
   - `POST /api/v1/cards/:id/review` — `{ rating, elapsedMs }`; o servidor calcula o agendamento (o cliente nunca manda `due_at`)
   - `GET /api/v1/review/summary` — "cartas para hoje" por deck e total
8. **"Dia" do usuário:** limite de novas por dia e "hoje" dependem do fuso. Ver pergunta 3.
9. Mesma estrutura de módulo (`routes/service/repository/schemas`), `user_id` em toda query, testes de acesso cruzado.

## Perguntas abertas (decididas em 2026-12-01)
1. **Algoritmo:** FSRS com `ts-fsrs`. ✔
2. **Formato da carta:** texto simples com quebras de linha. ✔
3. **Virada do dia:** 04:00 no fuso do usuário (fuso do navegador, guardado nas preferências). ✔
4. **Novas por dia:** 20 por deck, ajustável por deck. ✔
5. **Sessão de revisão:** por deck e "revisar tudo que venceu". ✔

## Passos (depois das decisões)
1. Backend: migração (`items.type`, `cards`, `activity_events`, preferências de fuso), módulo `cards` + `review`, testes.
2. Frontend: deck na lista do tópico, página do deck, sessão de revisão, contador.
3. Wireframe da aba "Cartas" (pendente desde a Fase 0) junto com o frontend.

## Resultado — backend (2026-12-01)
- Migração `0005`: `items.type` aceita `flashcard_deck`; `items.settings` (jsonb); tabelas `cards`, `activity_events`, `user_preferences`.
- Módulo `modules/cards` (`routes/service/repository/schemas`) + `study-day.ts` (virada às 04:00 com `Intl`, sem biblioteca; trata horário de verão).
- Ajustes em relação à proposta: `cards.deck_id` (em vez de `item_id`); colunas `scheduled_days` e `learning_steps` (exigidas pelo `ts-fsrs` 5); fuzz do FSRS ligado; `activity_events` com FK `set null` (o histórico sobrevive).
- "Novas estudadas hoje" é contado pelos eventos (`stateBefore = 0` desde o início do dia de estudo), não por contador.
- O serviço aceita um relógio injetável (`buildApp(..., { clock })`) para os testes de agendamento e virada do dia.
- **83 testes** no backend (16 novos: `cards.spec.ts` e `study-day.spec.ts`), `typecheck` limpo.
