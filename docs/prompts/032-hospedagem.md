# 032 — Hospedagem na Vercel (preparação)

Data: 2026-12-02. Decisão do dono: custo zero. Escolhida a Vercel Hobby, no mesmo endereço para front e back, em São Paulo.

## Feito no código
- `vercel.json` com dois serviços (modo Services, em beta) e região `gru1`.
- Na Vercel o backend não roda migrações; rodar o backend local aplica no Neon (mesmo banco).
- IP real atrás do proxy (`trustProxy`) e limite de tentativas de login gravado no banco (migração 0011).
- Importação acima do limite da Vercel (4,5 MB) mostra mensagem própria.

## Publicação (a fazer)
1. Rodar o backend local uma vez (aplica a 0011) e fazer o push.
2. Importar o repositório na Vercel, na raiz.
3. Variáveis: `NODE_ENV=production`, `DATABASE_URL` (com pooling), `AUTH_SECRET` (o mesmo do `.env`), `BASE_URL` e `FRONTEND_ORIGIN` (endereço publicado, sem barra no fim), `ALLOW_SIGNUP=false`.
4. Conferir a região das funções, `/health`, login, recarregar uma página interna e ativar o 2FA.

## Não verificado
Nada foi testado na Vercel: `vercel.json`, build dos serviços e região no plano gratuito só se confirmam na publicação.
Limite geral de requisições continua em memória, por instância.

## Primeira publicação (2026-12-02)
O backend caía ao iniciar (`Cannot use import statement outside a module` em `src/app.js`). A Vercel escolhe `src/app.ts` antes de `src/server.ts` como entrada do Fastify. `app.ts` virou `build-app.ts` e `server.ts` passou a importar `fastify`. Falta confirmar na publicação.

## Segunda tentativa (2026-12-02)
A entrada passou a ser `src/server.js`, mas a função ainda a carregava como CommonJS. Pelo código do builder da Vercel, o formato vem do `package.json` do diretório de trabalho, que pode não ser `backend/`. Adicionados `package.json` com `"type": "module"` na raiz e em `backend/src/` (hipótese, a confirmar na publicação).

## Causa confirmada (build da Vercel rodado na máquina)
- Com um script `build` no backend, a Vercel montava a função a partir de `dist/`: o código ia para `src/`, mas `package.json` e `node_modules` ficavam em `backend/`.
- O script passou a se chamar `compile`. A Vercel compila o fonte para `.mjs`, com os caminhos alinhados.
- Os `package.json` extras da segunda tentativa foram removidos.
- Pacote remontado localmente: `/health` respondeu 200, após trocar nos arquivos de teste um caminho com barras que só o build no Windows gera.
- Não usar `npm run build` no backend: a Vercel o executaria.

## Resultado (2026-12-02): funcionando
Depois da correção do `build`, os pedidos ficavam sem resposta. A linha `await app.listen(...)` passou a ser `app.listen(..., callback)` e o dono conseguiu entrar. A explicação (a Vercel intercepta o `listen` e o `await` não terminava) é a leitura mais provável, não verificada nos fontes.

## Lições
- Antes de publicar mudança no backend ou no `vercel.json`: `npx.cmd vercel@latest build --prod` e conferir o pacote.
- O backend não pode ter script `build` (usar `compile`).
- Em `server.ts`, não esperar o `listen`.
- `vercel link`/`pull` criam `.vercel/` e `.env.local` na raiz (ignorados pelo git).

