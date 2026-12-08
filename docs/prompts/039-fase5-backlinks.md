# 039 — Fase 5: backlinks `[[nota]]`

Data: 2026-12-08

## Objetivo
Ligar uma nota a outra (ou a um deck) dentro do texto e mostrar, em cada nota e deck, quem cita ele.

## Decisões (do dono, 2026-12-08, todas as recomendadas)
- **Criar:** digitar `[[` abre um seletor que filtra notas e decks pelo título. O link guarda o **id** do destino, então renomear não quebra.
- **Destinos:** notas e decks (os tipos que usam o editor de texto).
- **Exibição:** painel "Mencionada em" abaixo da nota (no deck, "Mencionado em").
- **Destino apagado:** o link fica **riscado** e sem clique. Se o destino sair da lixeira, volta a funcionar sozinho.

## Implementação
- **Sem tabela nova nem migração.** O link é um nó `itemLink` do Tiptap (`attrs: { id, label }`) salvo no próprio conteúdo. Os backlinks são procurados no JSON com `jsonb_path_exists` (um usuário, poucos itens: não precisa de índice). Assim, lixeira, restauração, histórico de versões e importação já tratam os links sem código extra. A tabela `links` prevista em `docs/rules/dados.md` saiu do plano.
- `label` guarda o título na hora de ligar: entra na busca (`extract-text`) e na exportação Markdown como `[[Título]]`. Na tela, aparece o título **atual** do destino.
- Backend (`items/links.ts`):
  - `GET /api/v1/items/:id` (nota/deck) traz `links: [{ id, title, type, deleted }]`, com a situação de cada destino citado. Id inexistente ou de outro usuário volta como apagado e sem título. Item num tópico apagado conta como apagado.
  - `GET /api/v1/items/:id/backlinks`: itens vivos que citam este, com o tópico de cada um (o próprio item fica fora).
  - `GET /api/v1/link-targets?q=&exclude=&limit=`: notas e decks vivos por título (`ilike`, `%` literal), os mais recentes primeiro.
- Frontend (`features/item-links/`):
  - `ItemLinkNode`: nó do Tiptap com regra de entrada `[[`, que tira os colchetes e abre o seletor na posição do cursor.
  - `LinkPicker`: combobox com setas, Enter e clique. Esc cancela e devolve `[[` com o foco no editor. Clicar fora também cancela, mas sem roubar o foco.
  - `ItemLinkLabel`: separado do nó para o diário não carregar o Tiptap.
  - `Backlinks`: o painel, na nota e no deck.
  - O diário mostra os links (título atual, riscado se apagado).

## Resultado (2026-12-08)
- Backend: **139 testes passando** (`backlinks.spec.ts` novo: extração de ids, busca/Markdown, backlinks sem o próprio item nem apagados, riscado e restaurado, tópico apagado, seletor, isolamento entre usuários, sessão). Typecheck ok; `npx vercel build --prod` ok.
- Frontend: **123 testes passando** (novos: `LinkPicker`, `Backlinks`, `NoteContent`, links na `NotePage`). Typecheck, lint e build ok. O chunk do diário continua sem Tiptap (11,5 kB).

- Conferido pelo dono no navegador (desktop, Brave): `[[` abre o seletor e o link entra na nota. Enviado para a `main` em 2026-12-08.

## Pendências
- Não conferidos no navegador: riscado e restauração, Esc, 360 px, clique no link dentro do editor e visual no diário.
- Um link criado agora aparece riscado em outra nota aberta só depois de recarregar (a situação vem com o GET da nota).
