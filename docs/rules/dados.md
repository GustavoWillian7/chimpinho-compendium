# Regras — Dados

## Modelo base
- **users** — gerenciado pela lib de auth.
- **nodes** — árvore: `id, user_id, parent_id, path, title, icon, color, position, archived_at, deleted_at`.
- **items** — conteúdo dentro de um node: `id, user_id, node_id, type, title, content (jsonb), position, deleted_at`.
  - `type`: `note | flashcard_deck | checklist | link`
  - `content` por tipo: nota e deck usam o JSON do Tiptap; checklist `{ type: 'checklist', entries: [{ id, text, done }] }`; link `{ type: 'link', url, description? }` (só `http`/`https`).
- **cards** — `id, user_id, deck_id (item), front, back, position, state, due_at, stability, difficulty, scheduled_days, learning_steps, reps, lapses, last_review_at, deleted_at`.
- **activity_events** — só inserção: `id, user_id, type, occurred_at, item_id, card_id, data (jsonb)`. Base de XP/metas/conquistas.
- **user_preferences** — `user_id, timezone`.
- **goals** — `user_id, title, period, objectives (jsonb)`.
- **achievements** — conquistas do usuário: `user_id, title, metric, target`. As fixas ficam no código (`progress/rules.ts`).
- XP, nível, medalhas e desbloqueios são calculados dos eventos, nunca guardados.
- **attachments** — `id, user_id, item_id, storage_key, filename, mime, size_bytes, created_at`.
- **tags** / **item_tags** — tags por usuário (nome único sem diferenciar maiúsculas), N:N com items.
- **favoritos** — `favorited_at` em `nodes` e `items` (null = não favorito).
- **Links `[[nota]]`** — sem tabela: nó `itemLink` (`attrs: { id, label }`) dentro do conteúdo Tiptap; backlinks buscados com `jsonb_path_exists` (decidido em 2026-12-08, ver `039`).

## Regras
1. Toda tabela tem `id` UUID, `user_id`, `created_at`, `updated_at`.
2. Exclusão é *soft delete* (`deleted_at`); lixeira purgada após 30 dias. `trash_id` (nodes e items) agrupa o que foi apagado junto com um tópico.
3. Árvore: `parent_id` + `path` materializado; mover um node atualiza o `path` dos descendentes em transação.
4. Ordenação manual por `position` (fractional index), sem renumerar irmãos.
5. Conteúdo de nota guardado como JSON do Tiptap; exportação em Markdown deve ser sempre possível.
6. Flashcards usam FSRS (`ts-fsrs`), decidido em 2026-12-01. O dia de estudo vira às 04:00 no fuso do usuário.
7. Busca: Postgres full-text (`tsvector`, config `portuguese`) sobre título e texto extraído.
8. Anexos: binário no R2, só metadados no banco. `storage_key` = `{user_id}/{uuid}`.
9. Migrações versionadas; nunca editar migração já aplicada.
10. Exportar/importar JSON e Markdown é requisito do produto (sem lock-in).
11. Cartões também entram por texto (`P:`/`R:` ou exportação do Anki): o navegador lê os arquivos; o servidor cria ou reaproveita tópicos e decks pelo nome e pula cartão com a mesma frente no deck (ver `042`).
