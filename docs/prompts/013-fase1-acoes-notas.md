# 013 — Fase 1: mover, reordenar e apagar notas pela lista do tópico

Data: 2026-12-01

## Objetivo
Organizar as notas sem abrir cada uma: reordenar dentro do tópico, mover para outro tópico e apagar, direto da lista em `/topics/:nodeId`. O backend já tinha tudo (`POST /api/v1/items/:id/move`, `DELETE /api/v1/items/:id`, ver 004).

## Decisões
1. **Botões, não arrastar:** cada linha tem ↑, ↓, ⇄ (mover) e ✕ (apagar), com alvo de toque de 44 px e `aria-label` com o título da nota (ex.: "Subir: Hiragana"). Arrastar fica para depois, junto com a árvore.
2. **Reordenar:** ↑ manda `beforeId` da nota anterior; ↓ manda `afterId` da seguinte. Ficam desabilitados nas pontas e enquanto uma ação está em andamento.
3. **Mover:** ⇄ abre na própria linha um `<select>` com a árvore achatada (recuo por nível), sem o tópico atual. A nota vai para o fim do destino.
4. Depois de mover, invalida **todas** as listas de notas (`['items', 'node']`), porque mudam duas.
5. **Erros:** destino arquivado (`409 node_archived`) tem mensagem própria; o resto mostra "Não foi possível concluir".
6. Apagar pede confirmação (`window.confirm`, igual à árvore e ao editor).

## Resultado
- `lint`, `typecheck`, `build` e **19 testes** passam (4 novos em `TopicPage.test.tsx`: subir/descer e pontas desabilitadas, mover sem oferecer o tópico atual, aviso de destino arquivado, apagar com e sem confirmação).
- **Não verificado no navegador.**

## Pendências
- Arrastar para reordenar e mover (mobile e desktop).
- Sem atualização otimista: a lista reordena depois da resposta do servidor (rápido no local; rever com o backend hospedado).
- O seletor de destino não indica tópicos arquivados (a árvore da API não traz `archivedAt`); o erro só aparece depois de tentar.
