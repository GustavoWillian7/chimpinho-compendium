# 016 — Fase 2: tags e favoritos

Data: 2026-12-01

## Objetivo
Segundo recorte da Fase 2: marcar notas e decks com tags livres, achar itens por tag e ter atalhos para o que é mais usado.

## Decisões do dono (2026-12-01)
1. **Favoritos:** notas, decks e tópicos.
2. **Tags:** livres, com sugestões (criadas ao digitar); sem cores por enquanto.
3. **Itens de uma tag:** pela busca com filtro (sem tela nova).

## Decisões de implementação
- **Schema** (migração `0006`): `tags` (nome único por usuário sem diferenciar maiúsculas, índice em `lower(name)`), `item_tags` (N:N, com `id`/`user_id`/datas como as demais tabelas) e `favorited_at` em `nodes` e `items`.
- **`PUT /api/v1/items/:id/tags`** substitui a lista inteira (o editor manda o estado atual). Numa transação: cria as que faltam, reaproveita a grafia existente (`JLPT` e `jlpt` são a mesma tag), remove vínculos e **apaga tags que ficam sem item**, para as sugestões não acumularem lixo. Até 20 tags por item, 1–50 caracteres, sem caracteres de controle.
- Items (lista, detalhe, busca) vêm com `favorite` e `tags`. Favoritar é `PATCH { favorite }` em items e nodes; `GET /api/v1/favorites` lista os vivos, mais recentes primeiro.
- **Busca:** `q` passou a ser opcional quando há `tag`. Só com tag, lista os itens da tag por data e o trecho é o começo do texto.
- Módulo `modules/tags` com `routes → service → repository` (regra 4 da arquitetura).
- **Frontend** (`features/tags/`):
  - `TagEditor` na nota e no deck: chips com "×", campo "+ tag" com sugestões (`datalist`), Enter ou vírgula adiciona, Backspace no campo vazio remove a última. Mostra na hora e desfaz com aviso se o servidor recusar.
  - Cada tag é um link para `/search?tag=…`; a busca mostra o filtro como chip removível e combina com o texto.
  - `FavoriteButton` (★/☆, `aria-pressed`) na nota, no deck e no título do tópico; muda na hora e volta se falhar.
  - Lista do tópico mostra ★ e as tags de cada item; tela inicial ganhou o painel "Favoritos" (some quando vazio).

## Resultado
- Backend: **90 testes** (7 novos em `tags.spec.ts`: reaproveitamento sem diferenciar maiúsculas, tags órfãs, validação, busca por tag, favoritos, acesso cruzado), `typecheck` limpo.
- Frontend: `lint`, `typecheck`, `build` e **50 testes** (7 novos: editor de tags, favorito, filtro na busca, painel de favoritos). JS inicial: 320 kB (102 kB gzip).
- Bug achado pelos testes: o `FavoriteButton` deixava uma promise rejeitada sem tratamento quando o servidor recusava; corrigido.
- **Não verificado no navegador.** A migração `0006` roda sozinha no próximo `npm run dev` do backend.

## Pendências
- Renomear e apagar tags de forma global (hoje só somem quando nenhum item as usa).
- Cores de tag e tela de tags com contagem (o endpoint `GET /api/v1/tags` já devolve `count`).
- Favoritar direto pela árvore e pela lista do tópico (hoje só na página do item/tópico).
- O `datalist` tem visual do navegador; trocar por sugestões próprias se incomodar no mobile.
