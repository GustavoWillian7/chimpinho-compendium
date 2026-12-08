# 040 — Fase 5: leitura offline

Data: 2026-12-08

## Objetivo
Abrir o app sem internet e ler as notas, checklists, links, decks e o diário.

## Decisões (do dono, 2026-12-08, todas as recomendadas)
- **O que salvar:** tudo, automaticamente. Uma cópia de todos os tópicos e itens vivos.
- **Sem rede:** só ler. Editar, criar, apagar e revisar ficam bloqueados, com um aviso no topo.
- **Privacidade:** vale em qualquer navegador; a cópia é apagada ao clicar em "Sair" e quando entra outro usuário.
- **Atualização:** ao abrir o app (se a cópia tiver mais de 10 min), quando a internet volta e pelo botão "Atualizar agora" em Ajustes, que mostra quando a cópia foi salva.

## Implementação
- **Backend:** `GET /api/v1/offline/snapshot` (`modules/offline/`) devolve `{ version, userId, generatedAt, responses }`, em que `responses` traz a resposta de cada rota de leitura pelo caminho exato que o frontend pede: `/api/v1/me`, `/nodes`, `/tags`, `/favorites`, `/review/summary`, `/preferences`, `/nodes/:id/items`, `/items/:id` (com `links`), `/items/:id/backlinks` e `/items/:id/cards`.
  - É montada com consultas em lote, porque o limite de 120 requisições/min impede baixar item por item.
  - Os formatos vêm das mesmas funções das rotas: `toItemSummary`, `toItemDetail`, `extrasFromContent` e `toCard` passaram a ser exportadas.
  - O teste compara **cada** resposta da cópia com a rota real.
  - `cache-control: private, no-store`.
- **Frontend:**
  - `lib/offline/store.ts`: a cópia num registro do IndexedDB, com espelho em memória.
  - `lib/api.ts`: numa falha de **rede**, uma leitura busca o caminho na cópia; se não achar (ou se for escrita), lança `ApiError(0, 'offline')`. Um estado "offline" é ligado na falha e desligado na próxima resposta do servidor.
  - React Query com `networkMode: 'always'` (no padrão, as consultas ficariam pausadas com o navegador offline) e sem repetir tentativas em erro offline.
  - `lib/offline/sync.ts`: `syncSnapshot`, `syncIfStale`, `useSnapshot`, `useOffline`.
  - `Shell`: sincroniza ao abrir e no evento `online`; faixa "Sem conexão: modo leitura" no topo; "Sair" apaga a cópia antes de tudo e sai mesmo sem conexão.
  - Só leitura: na nota, editor travado, título só leitura, sem barra de formatação, Histórico e Apagar desativados; checklist e deck dentro de `<fieldset disabled>`.
  - Ajustes > "Leitura offline": quando a cópia foi salva e o botão "Atualizar agora".
- **Service worker** (`compendium-shell-v2`): no build, um plugin do Vite gera `asset-list.json`. O SW guarda todos os arquivos (inclusive telas nunca abertas, como o diário) e o `index.html` na instalação e a cada sincronização, e descarta os de builds antigos.

## Resultado (2026-12-08)
- Backend: **142 testes passando** (`offline.spec.ts`: igualdade com cada rota, apagados fora, isolamento entre usuários, sessão). Typecheck ok; `npx vercel build --prod` ok.
- Frontend: **133 testes passando** (novos: leitura pela cópia, erro offline, saída do modo offline, sincronização, seção de Ajustes, nota só leitura offline). Typecheck, lint e build ok.

## Pendências
- **Não visto no navegador.** O SW só roda no build de produção: testar com `npm run build` + `npm run preview` ou no publicado, com o modo offline do DevTools e no celular instalado.
- Sem conexão, ficam sem dados: busca, perfil/progresso, lixeira, histórico de versões e revisão de cartões.
- A cópia fica no aparelho até "Sair". Se a sessão expirar sem "Sair", ela continua legível offline naquele aparelho.
