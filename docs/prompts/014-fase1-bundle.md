# 014 — Fase 1: editor carregado sob demanda

Data: 2026-12-01

## Objetivo
Tirar o Tiptap/ProseMirror do bundle inicial: login, árvore, tópicos e busca não precisam do editor.

## Decisões
1. **`lazy` da rota** (React Router 7) em `notes/:id`, em vez de `React.lazy` + `Suspense`: o roteador baixa o chunk antes de trocar de página, então a tela anterior continua visível e não há estado de carregamento extra.
2. Os outros arquivos que citam o Tiptap (`notes/api.ts`, `notes/drafts.ts`) só importam **tipos**, que somem no build.
3. **Chunk sumido após deploy** (`lib/lazy-page.ts`): se o `import()` falhar, recarrega a página **uma vez** (flag no `sessionStorage`) para pegar o `index.html` novo; na segunda falha, o erro segue para o roteador. Rascunhos da nota sobrevivem ao recarregamento (também ficam no `sessionStorage`, ver 011).
4. O service worker não mudou: o chunk do editor entra no cache de `/assets/*` na primeira vez que uma nota é aberta.

## Resultado
| | Antes | Depois |
|---|---|---|
| JS inicial | 710 kB (228 kB gzip) | **300 kB (97 kB gzip)** |
| Chunk do editor | — | 414 kB (133 kB gzip), só ao abrir uma nota |

- Aviso do Vite de chunk acima de 500 kB sumiu.
- `lint`, `typecheck`, `build` e **22 testes** passam (3 novos em `lib/lazy-page.test.ts`).
- **Não verificado no navegador** (abrir uma nota e ver o chunk `NotePage-*.js` na aba Network).

## Pendências
- Ao clicar numa nota há uma pequena espera na primeira abertura (download do chunk). Se incomodar no mobile, pré-carregar o chunk quando a lista do tópico aparecer.
