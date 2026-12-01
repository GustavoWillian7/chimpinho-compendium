# 017 — Fase 2: checklists e links

Data: 2026-12-01

## Objetivo
Último recorte da Fase 2: dois tipos novos de item dentro dos tópicos, `checklist` e `link` (endereço salvo). Os backlinks `[[nota]]` continuam na Fase 5.

## Decisões do dono (2026-12-01)
1. **Armazenamento:** entradas da checklist em JSON no `content` do item (sem tabela nova).
2. **Uso:** checklist reutilizável: marca e desmarca livremente, botão "Desmarcar tudo", progresso "3 de 7".
3. **Título do link:** manual (URL, título e descrição opcional; sem título, usa o domínio). O servidor nunca acessa a URL (sem risco de SSRF).
4. **Eventos:** `checklist_completed` só quando a checklist fica completa.

## Decisões de implementação
- **Migração `0007`:** só amplia o `CHECK` de `items.type` para `note, flashcard_deck, checklist, link`.
- **Formato do `content` por tipo** (validado com `discriminatedUnion` do Zod; o tipo do item decide o formato aceito, senão `400 content_type_mismatch`):
  - checklist: `{ type: 'checklist', entries: [{ id, text, done }] }`, até 500 entradas, texto de 1–500 caracteres numa linha só, `id` único na lista.
  - link: `{ type: 'link', url, description? }`. **Só `http:`/`https:`** (um `javascript:` salvo viraria XSS ao abrir), até 2048 caracteres; descrição até 5000.
- Criar checklist sem conteúdo começa vazia; criar link sem conteúdo responde `400 url_required`.
- **Busca:** `extractItemText` monta o texto das entradas (uma por linha) ou URL + descrição.
- **Lista do tópico:** o resumo traz `progress: { done, total }` nas checklists e `url` nos links, calculados no SQL sem trazer o `content` inteiro.
- **Evento:** o serviço compara o antes e o depois; quando a lista passa de incompleta para completa (com pelo menos uma entrada), grava `checklist_completed` (`data: { entries }`) **na mesma transação** do update. Desmarcar e completar de novo gera outro evento (é reutilizável); renomear uma checklist já completa, não. XP continua só de estudo (regra da Fase 4), então repetir não dá vantagem.
- **Frontend:**
  - `lib/paths.ts`: rotas `/checklists/:id` e `/links/:id`, e `itemKind` para os rótulos (favoritos). Nota aberta por `/notes/:id` com outro tipo redireciona para a página certa.
  - `components/TitleEditor.tsx`: título com ✎, extraído do deck e reaproveitado nas páginas novas.
  - **Checklist** (`features/checklists/`): caixa de seleção com o texto como rótulo (alvo de toque de 44 px), ✎ edita no lugar (Enter salva, Esc cancela), ✕ apaga, campo "Nova entrada" que limpa e mantém o foco, barra de progresso, "Checklist completa!" e "Desmarcar tudo" com confirmação. Mostra na hora e salva a lista inteira **uma requisição por vez**: se marcar várias entradas rápido, vai só o estado mais recente. Se falhar, avisa e mantém o que foi marcado; a próxima mudança tenta de novo.
  - **Link** (`features/links/`): botão "Abrir link ↗" (nova aba, `rel="noopener noreferrer"`), edição de URL e descrição. "example.com" vira "https://example.com". O front também confere o protocolo antes de pôr qualquer URL num `href`.
  - **Lista do tópico:** botões "Nova checklist" e "Novo link". O link abre um formulário no próprio tópico (URL + título opcional) e não sai da lista. Checklists mostram o selo `☑ 2/5`; links mostram o domínio e um ↗ que abre direto.
  - `newEntryId` usa `crypto.randomUUID` com alternativa, porque no celular acessando pela rede local (sem https) ele não existe.

## Resultado
- Backend: **101 testes** (8 novos em `checklists-links.spec.ts`: progresso na lista, evento só ao completar e de novo após recomeçar, checklist vazia não conta, validação das entradas, conteúdo de outro tipo, CRUD e busca de link, URLs perigosas, acesso cruzado; 3 novos em `extract-text.spec.ts`), `typecheck` limpo.
- Frontend: `lint`, `typecheck`, `build` e **67 testes** (17 novos: página da checklist, incluindo gravações em série e erro; página do link; formulário e selos na lista do tópico; `url.ts`). JS inicial: 332 kB (104 kB gzip).
- **Não verificado no navegador.** A migração `0007` roda sozinha no próximo `npm run dev` do backend.

## Pendências
- Reordenar entradas da checklist (hoje novas entram no fim). Ficou de fora para não lotar a linha no mobile; possível com arrastar ou ↑↓ no modo de edição.
- Prévia do link (título/imagem buscados automaticamente): descartada por ora (SSRF); reavaliar se fizer falta.
- `checklist_completed` ainda não aparece em lugar nenhum; entra no Histórico do Log na Fase 4.
- Exportação em Markdown (regra 10 de `dados.md`) precisa cobrir os formatos novos quando for feita (checklist vira `- [x] …`).
