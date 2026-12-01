# 008 — Fase 1: página de nota com editor Tiptap

## Objetivo
Ligar o frontend ao módulo `items` (004): listar notas de um tópico, criar, editar com Tiptap e apagar.

## Decisões
1. **Rotas:** `/topics/:nodeId` (lista de notas do tópico) e `/notes/:id` (editor). O título do tópico na árvore virou link para `/topics/:id`.
2. **Editor:** Tiptap v3 com `StarterKit` (negrito, itálico, H2/H3, listas, citação). Texto limpo; o estilo "diário" fica só para o modo de leitura (Fase 5).
3. **Autosave:** debounce de 800 ms, um único `PATCH` com `title` e/ou `content`. Grava o que estiver pendente ao sair da página. Indicador de estado (`Salvo`, `Salvando…`, `Alterações não salvas`, erro); em erro, o pendente é mantido e reenviado na próxima edição.
4. **Título vazio não é enviado** (o backend exige 1+ caracteres).
5. **Cache da nota com `gcTime: 0`:** o editor inicia a partir do que foi buscado; um cache antigo mostraria texto desatualizado ao reabrir a nota.
6. Nota nova nasce com o título "Sem título" e já abre no editor.

## Resultado (2026-11-23)
- Implementado: `features/notes/` (`api`, `useNotes`, `TopicPage`, `NotePage`), rotas, estilos do editor e strings.
- `typecheck`, `lint`, `build` passam; **10 testes** (3 novos: carregar nota, autosave do título, título vazio não é enviado).
- **Verificado no navegador pelo dono (2026-11-23):** o fluxo funcionou contra o backend real. Toolbar, foco e toque no mobile não foram conferidos com atenção.

## Pendências
- Autosave do **conteúdo** sem teste automatizado (o jsdom não simula bem a digitação no ProseMirror); só validado à mão.
- ~~Bundle acima de 500 kB por causa do Tiptap~~ — editor carregado sob demanda, ver `014-fase1-bundle.md`.
- ~~Se o salvamento falhar e o usuário sair da página, o pendente se perde~~ — agora fica como rascunho no `sessionStorage`, ver `011-fase1-sessao-expirada.md`.
- ~~Mover/reordenar notas e apagar pela lista do tópico~~ — feito, ver `013-fase1-acoes-notas.md`.
- Anexos no editor (depende do R2 real), busca na UI, PWA.
