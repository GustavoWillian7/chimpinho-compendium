# 000 — Plano geral

## Respostas de planejamento
- Uso inicial: só do dono, expansão possível → desenhar multiusuário desde o início.
- Desktop e mobile com igual prioridade → mobile-first + PWA.
- Backend Node próprio.
- Anexos (inclusive áudio) já no MVP.

## Fases
**Fase 0 — Fundação**
- [x] Estrutura de pastas e documentação inicial
- [x] Paleta final (terracota mantido)
- [x] Fontes: decidido usar alternativas livres (Anton, Source Sans 3, Roboto Slab)
- [x] Better Auth validado com Fastify (spike aprovado, ver `002-fase1-spike-auth.md`)
- [x] ORM: Drizzle
- [x] Wireframes v1: `docs/design/wireframes/index.html` (menu, índice, detalhe, roda; desktop + mobile)

**Fase 1 — MVP** (em andamento)
- [x] Backend base + Auth (login, sessão, 2FA TOTP, cadastro desligado)
- [x] Árvore de tópicos (CRUD, mover, reordenar, soft delete em cascata) — ver `003-fase1-modulo-nodes.md`
- [x] Notas com editor rico — backend (módulo `items`), ver `004-fase1-modulo-items.md`. O editor Tiptap em si entra com o frontend.
- [x] Anexos (imagem, áudio, PDF) via R2 com URL assinada — backend (módulo `attachments`), ver `005-fase1-modulo-anexos.md`. Falta configurar o bucket R2 real e a UI no frontend.
- [x] Busca básica — backend (módulo `search`), ver `006-fase1-busca-basica.md`
- [x] Frontend base: scaffold, login (com TOTP), shell responsivo e árvore de tópicos — ver `007-fase1-frontend-base.md`
- [x] Página de nota com editor Tiptap (autosave) — ver `008-fase1-frontend-notas.md`. Conferido no navegador pelo dono (2026-11-23).
- [ ] UI de anexos (depende do R2 real)
- [x] Busca na UI — ver `009-fase1-frontend-busca.md` (conferida no navegador pelo dono, 2026-11-24)
- [x] PWA instalável — ver `010-fase1-pwa.md` (opção "Instalar" aparece no desktop, 2026-11-24; Cache Storage sem /api/ conferido; offline e mobile não testados)

- [x] Sessão expirada no meio do uso (volta ao login, rascunho da nota preservado) — ver `011-fase1-sessao-expirada.md` (conferido no desktop, 2026-12-01)
- [x] CI (GitHub Actions: backend e frontend) — ver `012-fase1-ci.md` (primeira execução no GitHub passou, 2026-12-01)
- [x] Mover, reordenar e apagar notas pela lista do tópico — ver `013-fase1-acoes-notas.md` (conferido no desktop, 2026-12-01)
- [x] Editor carregado sob demanda (bundle inicial 710 → 300 kB) — ver `014-fase1-bundle.md` (conferido no desktop, 2026-12-01)

**Situação em 2026-12-01:** Fase 2 fechada e conferida no desktop pelo dono; tudo na `main`.
- Fase 1 fechada (exceto UI de anexos, que depende de configurar o bucket R2 real).
- Conferência no desktop (2026-12-01): tudo ok; o único bug (estrela da nota) foi corrigido na 018, que também trocou o `window.confirm` por um modal no estilo RDR2.
- **Falta conferir:** mobile (360 px, toque) e PWA offline (precisa de `build` + `preview`).
- Escolhida a Fase 3 antes da Fase 4 (os eventos `card_reviewed` e `checklist_completed` já estão sendo gravados). Pendências pequenas de cada etapa estão na seção "Pendências" de cada `NNN-*.md`.

**Fase 2 — Estudo** (concluída; conferida no desktop, falta mobile)
- [x] Decks e flashcards com repetição espaçada (FSRS) — ver `015-fase2-decks-flashcards.md` (conferido no desktop, 2026-12-01)
- [x] Registro de eventos de atividade (base da gamificação, ver Fase 4) — `card_reviewed` por enquanto
- [x] Tags e favoritos — ver `016-fase2-tags-favoritos.md` (conferido no desktop; bug da estrela na nota corrigido na 018)
- [x] Checklists e links — ver `017-fase2-checklists-links.md` (conferido no desktop, 2026-12-01)
- [x] Modal de confirmação no estilo RDR2 no lugar do `window.confirm` — ver `018-conferencia-desktop-e-modal.md` (conferido no desktop, 2026-12-01)

**Fase 3 — Conforto e segurança**
- [x] Lixeira — ver `019-fase3-lixeira.md`
- [x] Exportar/importar (JSON + Markdown .zip) — ver `020-fase3-exportar-importar.md`
- [x] Histórico de versões das notas — ver `021-fase3-historico.md`
- [x] 2FA na interface e redefinição de senha — ver `022-fase3-seguranca.md`
- [x] Roda de criação rápida — ver `023-fase3-roda.md`

**2026-12-10:** importação de cartões de arquivos de texto (`042-importar-cartoes.md`): `P:`/`R:` e exportação do Anki em texto, por pasta (Ajustes) ou dentro de um deck, com prévia e repetidos pulados. Implementada, testada e vista em captura; falta o dono testar com a pasta `TCE-GO` e o deck do Anki. Só commit local; push quando o dono confirmar.

**Onde paramos (2026-12-08):** anexos adiados (o R2 pede cartão; ficam como futuro). Fase 5 iniciada pelo modo diário (`038-fase5-modo-diario.md`): implementado e aprovado pelo dono ("gostei de como ficou") e enviado para a `main` em 2026-12-08. Em seguida, backlinks `[[nota]]` (`039-fase5-backlinks.md`): implementados e testados (sem migração); o dono testou o `[[` no navegador ("deu certo") e o código foi enviado para a `main` em 2026-12-08. Em seguida, leitura offline (`040-fase5-leitura-offline.md`): implementada e testada; enviada para a `main` em 2026-12-08 a pedido do dono, **antes** de ser conferida no navegador. Falta o teste à mão no publicado (desktop offline e celular instalado). Por fim, estatísticas (`041-fase5-estatisticas.md`): implementadas, testadas e vistas em captura; enviadas para a `main` em 2026-12-08 a pedido do dono, antes da conferência dele com dados reais. Com isso, os itens planejados da Fase 5 estão feitos (anexos seguem adiados).

**Fase 4 (2026-12-03):** funcionalidades planejadas da Fase 4 publicadas; sessão pausada pelo dono.
- [x] Perfil e XP, tela de capítulo (`033`), metas e modo de teste (`034`) — testados pelo dono
- [x] Conquistas (`035`) — tela vista pelo dono
- [x] Toasts e Log (`036`) — teste à mão não confirmado
- [x] Hub "Progresso" e Conclusão total (`037`) — teste à mão não confirmado

Para retomar, quando o dono quiser:
- [ ] Testar à mão o Log, os toasts, o hub e a Conclusão total (também em 360 px); criar e apagar uma conquista própria
- [ ] Ativar o 2FA (o endereço é público; não confirmado)
- [ ] Remover o modo de teste quando não for mais útil (ver `034`: manter o filtro se houve descartes)
- [ ] Escolher o próximo trabalho: anexos (depende do R2) ou Fase 5

**2026-12-03 (início do dia):** celular conferido pelo dono. Fase 4 iniciada: perfil e XP (`033-fase4-perfil-xp.md`), perfil visto pelo dono e publicado.

**Situação em 2026-12-02:** app publicado em https://chimpinho-compendium.vercel.app (login conferido pelo dono), banco no Neon em São Paulo, ajuste visual RDR2 implementado (`026` a `032`). Próxima sessão:
- [ ] Conferir o publicado: tópicos aparecem, F5 numa página interna, região `gru1`, tempo de resposta.
- [ ] Ativar o 2FA (o endereço é público).
- [ ] Testar no celular: 360 px, toque, instalar o PWA, offline.
- [ ] Conferir os detalhes do visual contra as referências.
Depois: anexos (R2) ou Fase 4 (gamificação), só quando o dono pedir. Sons: descartados (o dono só queria os originais do jogo, que não vão para o projeto).

**Ajuste visual (RDR2)**. Plano em `docs/design/plano-ajuste-telas.md`; diferenças em `docs/design/auditoria.md` (Fase 0 feita, nada do visual alterado).
Ordem aprovada:
- [x] Medir cores nas referências e testar fontes livres (`docs/design/spec.md`, aprovada)
- [x] Base comum: textura, bordas pinceladas, moldura e ícones (`026-visual-base.md`)
- [x] Roda de criação (`027-visual-roda.md`)
- [x] Menu, índice de tópicos e página do tópico (`028-visual-telas.md`, primeira impressão aprovada; detalhes a conferir)

Decidido (2026-12-02):
- Desktop: menu lateral no lugar das abas do topo; no celular as abas continuam embaixo.
- Barra de progresso do tópico: % de itens de checklist marcados, escondida sem checklist; tabela com contagem por tipo.

**Fase 4 — Progresso e gamificação** (depois da Fase 2)
- Perfil do "personagem": nome, patente/título, nível, barra de XP ("100/200 para o próximo nível") e recompensas a descobrir
- Patentes como capítulos: cada patente nova abre com tela cheia estilo "Capítulo II" + nome em cursiva
- Metas definidas pelo usuário (diária, semanal, mensal; várias ao mesmo tempo): métrica + alvo + período, contadas no fuso do usuário
- Metas com vários objetivos e medalhas bronze/prata/ouro conforme quantos foram cumpridos (progresso parcial conta)
- Conquistas: fixas do app e também criadas pelo usuário; grade de emblemas com estados bloqueado/desbloqueado
- Toasts in-app e Log com 3 abas: Tarefas (metas ativas), Checklist (objetivos do dia) e Histórico (conquistas e eventos) — sem push
- Hub "Progresso" com cards e contadores "X de Y" e tela de Conclusão total por categoria
- Regras: XP só de estudo e revisão (notas não contam); teto diário; streaks sem punição
- Tudo derivado de eventos de atividade (ver "Decisões de gamificação")

**Fase 5 — Polimento**
- Backlinks `[[nota]]`, estatísticas de estudo, cache offline de leitura
- Modo de leitura de notas em estilo diário (página dupla no desktop, página única no mobile)

## Decisões de gamificação
- Estilo visual e textual: western RDR2 (patentes, textos temáticos).
- Referências em `docs/references/rdr2/`; mapeamento completo tela a tela em `docs/references/README.md`. Resumo: `hint` (toasts), `quest-log` png/jpg + `RDR2_118` (Log em abas e medalhas), `challenges` (metas), `RDR2_22` (conquistas), `tutorial` (perfil/XP), `progress` + `stats` (hub e conclusão total), `chapter` (subida de patente), `RDR2_108`/`114` (cartões especiais), `Diario-de-Arthur-Morgan` (leitura de notas). Atenção: `achievements` é a tela Activities e `tutorial` é a tela Health.
- Tela de subida de patente usa a mesma fonte manuscrita do modo diário.
- Registro de eventos de atividade (card revisado, tempo estudado etc.) deve ser criado já na Fase 2, para o histórico começar a existir. XP, nível, metas e conquistas são calculados a partir dele, nunca guardados como contador solto.
- Push notifications descartado: complexidade desnecessária (service worker, VAPID, agendador, hospedagem que hiberna, limitação no iOS).
- Fonte manuscrita do modo diário: livre (Google Fonts); registrar licença em `docs/design/licencas-fontes.md`.
- No editor, manter texto limpo e legível; o estilo diário vale só para leitura.

## Como organizar as anotações (orientação de uso)
- Um tópico por área da vida (ex.: Xadrez, Japonês, Flauta, Trabalho); subtópicos só quando a área tiver partes distintas (ex.: Japonês → Vocabulário, Gramática, Kanji).
- Começar raso: notas direto no tópico; criar subtópicos quando passar de ~10–15 notas misturadas. Máximo de 2 níveis; a busca cobre o resto.
- Dividir por assunto, não por data; se precisar de data, pô-la no título da nota (`2026-11-23 Siciliana`). Títulos que funcionem na busca.
- Tags para cortes transversais (ex.: `JLPT`, `revisar`) e favoritos para o que se abre todo dia; mover notas pela lista do tópico.

## Persistência entre máquinas
- Sem `DATABASE_URL`, o backend usa PGlite em `backend/.data` (ignorado pelo git): os dados persistem **só na máquina local**. Clonar o repositório em outra máquina começa com banco vazio e sem usuário.
- **Neon configurado em 2026-12-02** nesta máquina (`DATABASE_URL` no `backend/.env`, conexão direta, branch `production`, região São Paulo `aws-sa-east-1`; o primeiro projeto, em Ohio, ficava lento). Em outra máquina: mesma `DATABASE_URL` e mesmo `AUTH_SECRET` (o 2FA depende dele). Ver `030-neon.md`.

## Hospedagem
- Vercel Hobby (gratuita), projeto `chimpinho-compendium`; push na `main` publica sozinho. Ver `032-hospedagem.md`.
- O app publicado e o local usam o **mesmo banco**: o que se apaga em um some no outro.
- Migrações novas: rodar o backend local antes do push (a Vercel não migra).

## Riscos
- Anexos de áudio consomem armazenamento: limitar tamanho por arquivo e monitorar cota do R2.
