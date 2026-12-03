# Backend

## Stack
Node, Fastify 5, TypeScript, Zod, Drizzle ORM, Better Auth (com 2FA TOTP), PostgreSQL (Neon em produção; PGlite em dev/testes), Cloudflare R2 (API S3) para anexos.

## Rodando
```
cp .env.example .env        # defina AUTH_SECRET (32+ caracteres)
npm install
npm run user:create -- voce@email.com "Seu Nome" "uma-senha-com-12-ou-mais"
npm run dev                 # http://localhost:3333
```
Sem `DATABASE_URL`, os dados ficam em `./.data/pglite` (ignorado pelo git).

### Windows (PowerShell)
- O `.env` é obrigatório: sem `AUTH_SECRET` o servidor não sobe. O `.env` está no `.gitignore`.
- A senha precisa ter 12+ caracteres.
- `npm run` passa por `cmd.exe`, que trata `&` como separador de comandos e corta a senha. Para senhas com `&` (e outros símbolos), chame o script direto, com aspas simples:
  ```
  node --import tsx src/scripts/create-user.ts 'voce@email.com' 'Seu Nome' 'sua-senha-com-12-ou-mais&@'
  ```
  Aspa simples dentro da senha vira `''`.

## Scripts
| Script | O que faz |
|---|---|
| `dev` | servidor com reload |
| `build` / `start` | compila e roda `dist` |
| `typecheck` | `tsc --noEmit` |
| `test` | vitest (usa PGlite em memória) |
| `db:generate` | gera migração a partir de `src/db/schema` |
| `user:create` | cria usuário (único jeito com `ALLOW_SIGNUP=false`) |
| `user:password` | redefine a senha: `npm run user:password -- <email> [--sem-2fa]`. Com o banco local (PGlite), pare o backend antes |

## Estrutura
```
src/
  config/env.ts        env validado com Zod
  db/                  client (PGlite|pg), schema/, migrations/
  plugins/auth-route.ts  ponte Fastify ↔ Better Auth
  modules/               nodes, items, cards, tags, attachments, search, trash, transfer, progress (routes → service → repository)
  auth.ts              configuração do Better Auth
  build-app.ts         buildApp(): helmet, cors, rate-limit, rotas
  server.ts            entrypoint
  scripts/             create-user
tests/                 testes de integração (HTTP real)
```
Módulos de domínio (`modules/nodes`, `items`...) entram como `routes → service → repository`.

## Endpoints atuais
- `GET /health`
- `GET|POST /api/auth/*` (Better Auth: sign-in, sign-out, two-factor/*)
- `GET /api/v1/me` (protegida; modelo para as demais)
- `GET /api/v1/nodes` — listar árvore (`?archived=true` inclui arquivados)
- `POST /api/v1/nodes` — criar node
- `GET /api/v1/nodes/:id` — detalhe de um node
- `PATCH /api/v1/nodes/:id` — atualizar título, ícone, cor, `favorite`
- `DELETE /api/v1/nodes/:id` — soft delete (em cascata nos descendentes)
- `POST /api/v1/nodes/:id/move` — mover/reordenar (`parentId`, `beforeId`, `afterId`)
- `POST /api/v1/nodes/:id/archive` — arquivar/desarquivar (`{ archived: boolean }`)
- `GET /api/v1/nodes/:nodeId/items` — listar items do node (sem `content`)
- `POST /api/v1/nodes/:nodeId/items` — criar nota ou deck (`title`, `type?`: `note` | `flashcard_deck`, `content?` em JSON Tiptap; 409 se o node está arquivado)
- `GET /api/v1/items/:id` — detalhe, com `content`
- `PATCH /api/v1/items/:id` — atualizar `title`, `content`, `favorite` e, em deck, `settings` (`{ newPerDay }`, padrão 20). Items vêm com `favorite` e `tags: [{ id, name }]`
- `PUT /api/v1/items/:id/tags` — `{ names: string[] }` (até 20, 1–50 caracteres): substitui as tags do item; cria as que faltam, reaproveita sem diferenciar maiúsculas e apaga tags que ficam sem item
- `GET /api/v1/tags` — `[{ id, name, count }]`
- `GET /api/v1/favorites` — `{ nodes: [{ id, title }], items: [{ id, nodeId, type, title }] }`, mais recentes primeiro
- `DELETE /api/v1/items/:id` — soft delete
- `POST /api/v1/items/:id/move` — mover/reordenar (`nodeId`, `beforeId`, `afterId`)
- `GET /api/v1/items/:deckId/cards` — cartas do deck; `POST` cria (`front`, `back`, texto simples)
- `PATCH /api/v1/cards/:id` — editar `front`/`back`; `DELETE` — soft delete
- `POST /api/v1/cards/:id/review` — `{ rating: 1-4, elapsedMs }`; agenda com FSRS e grava `card_reviewed` em `activity_events` (mesma transação)
- `GET /api/v1/review/queue?deckId=&limit=` — vencidas, depois novas do dia (limite por deck), depois aprendizado que vence em até 20 min; cada carta traz `next` (vencimento por resposta)
- `GET /api/v1/review/summary` — "cartas para hoje": `{ total, decks: [{ deckId, nodeId, title, due, new }] }`
- `GET/PUT /api/v1/preferences` — `{ timezone }` (IANA); o dia de estudo vira às 04:00 nesse fuso
- `POST /api/v1/items/:itemId/attachments` — reservar anexo (`filename`, `mime`, `sizeBytes`); devolve `{ attachment, upload }` com URL `PUT` pré-assinada. Imagem até 10 MB, PDF até 20 MB, áudio até 50 MB; SVG não é aceito
- `POST /api/v1/attachments/:id/complete` — confirmar o upload (confere o tamanho no bucket)
- `GET /api/v1/items/:itemId/attachments` — listar anexos confirmados
- `GET /api/v1/attachments/:id/download` — `{ url, expiresAt }` (URL assinada, 5 min)
- `DELETE /api/v1/attachments/:id` — soft delete
- `GET /api/v1/progress` — XP, nível e patente
- `GET /api/v1/history` — marcos alcançados (conquistas, níveis, medalhas)
- `GET|POST /api/v1/goals`, `DELETE /api/v1/goals/:id` — metas
- `GET|POST /api/v1/achievements`, `DELETE /api/v1/achievements/:id` — conquistas fixas e do usuário
- `POST|DELETE /api/v1/xp-test` — modo de teste (temporário)
- `GET /api/v1/search?q=<texto>&tag=<nome>&limit=<1-50>` — busca em título e conteúdo (`q` e/ou `tag`; só com `tag`, lista os items da tag por data e o `snippet` é o começo do texto) (full-text `portuguese` + prefixo no título). Devolve `{ id, nodeId, nodeTitle, nodeArchived, type, title, snippet, updatedAt, tags }`. O `snippet` marca os termos com `` (início) e `` (fim), nunca HTML: o cliente deve renderizar como texto e destacar por conta própria. Aceita aspas para frase e `-termo` para excluir

Sem `S3_*` no `.env`, as rotas de anexos respondem 503 `storage_not_configured`. Erros têm o formato `{ "error": "<codigo>" }`.

### Configurar o R2
1. Crie um bucket **privado** e um token de API (leitura e escrita) restrito a ele.
2. Preencha `S3_ENDPOINT` (`https://<ACCOUNT_ID>.r2.cloudflarestorage.com`), `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
3. Ao ligar o frontend, adicione no bucket uma regra de CORS que permita `PUT` e `GET` a partir da origem do app (o navegador envia o arquivo direto ao R2).

## Regras
`docs/rules/seguranca.md`, `dados.md`, `arquitetura.md`.
