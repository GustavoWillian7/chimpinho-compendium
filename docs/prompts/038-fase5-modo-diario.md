# 038 — Fase 5: modo diário

Data: 2026-12-08
Referência: `docs/references/rdr2/Diario-de-Arthur-Morgan-4-1080x1080.jpg`.

## Objetivo
Ler as notas de um tópico como um diário manuscrito: página dupla no desktop, página única no celular.

## Decisões (do dono, 2026-12-08)
- Anexos (R2) adiados: a Cloudflare pede cartão. Ficam como trabalho futuro.
- O diário mostra o **tópico inteiro**: cada nota é uma entrada (título + data de criação), em sequência, como num diário de verdade. Abre pelo tópico (primeira página) ou pela nota (na entrada dela).
- **Folhear**, não rolar: páginas de tamanho fixo; setas na tela, setas do teclado e deslize no celular; "Páginas X–Y de Z".
- **Só leitura**: botão "Editar" leva ao editor da nota que começa ou continua na página aberta.
- Fonte manuscrita: a mesma da tela de capítulo (`--font-script`, Homemade Apple), como já decidido no plano geral.

## Implementação
- Rota `/topics/:nodeId/diary?note=<id>`, carregada sob demanda.
- Conteúdo: só itens do tipo `note`. A lista do tópico não traz o conteúdo; cada nota é buscada com `GET /items/:id` (uma requisição por nota). Sem mudança no backend.
- Renderização do JSON do Tiptap em elementos React próprios (sem `innerHTML` e sem carregar o Tiptap).
- Paginação por colunas CSS (`column-fill: auto`, altura fixa): a quantidade de páginas vem de `scrollWidth`. As entradas correm umas atrás das outras (sem quebra forçada de página, que o Firefox não suporta em colunas). Recalcula ao redimensionar e depois que as fontes carregam.
- Desktop (≥ 1024 px): duas páginas por vez; abaixo disso, uma.
- Na nota, o botão "Diário" grava o que estiver pendente antes de abrir.
- "Editar": volta à nota de origem enquanto ela estiver à vista; senão, a entrada no topo da primeira página visível.

## Resultado (2026-12-08)
- Novo `features/diary/` (`DiaryPage`, `NoteContent`, `pages`), estilos `.diary-*` em `index.css`, textos em `t.diary`. `findNode` saiu do `TopicPage` para `tree/api.ts`.
- Entradas: "Ler como diário" no cabeçalho do tópico (só quando há nota) e "Diário" na nota.
- Testes: `pages.test.ts` (contas da paginação) e `DiaryPage.test.tsx` (entradas, tipos filtrados, link inseguro, botão Editar, vazio, erro). Frontend: **110 passando**; typecheck e build ok (chunk `DiaryPage` de 11 kB).
- Só frontend: sem rota de backend nem migração.

## Pendências
- **Não visto no navegador.** O jsdom não faz layout, então a paginação real (colunas, quantidade de páginas, lombada, deslize, abrir na nota certa) não foi testada. Conferir no desktop (vista dupla) e em 360 px.
- Tamanho da letra e altura das linhas foram escolhidos sem ver na tela: ajustar ao conferir.
- Um tópico com muitas notas faz uma requisição por nota.
