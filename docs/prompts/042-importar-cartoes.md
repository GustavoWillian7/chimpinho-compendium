# 042 — Importar cartões de arquivos de texto

Data: 2026-12-10

## Objetivo
Trazer para o app, antes do uso de verdade, os flashcards que o dono já tem: as anotações `P:`/`R:` da pasta `TCE-GO` e um deck do Anki (só texto, frente e verso, praticamente sem revisões).

## Decisões (do dono, 2026-12-10, todas as recomendadas)
- **Anki:** pela exportação em texto (“Notas em texto simples”), não pelo `.apkg`. O deck tem só texto e quase nenhum progresso, então não vale ler o SQLite nem converter o histórico para o FSRS.
- **Estrutura:** cada pasta vira um tópico (dentro dos tópicos das pastas de cima), com **um deck do mesmo nome juntando os arquivos dela** (`devops-01` + `devops-02` → deck “DevOps”). Arquivos soltos viram um deck cada, com o nome do arquivo.
- **Onde:** em Ajustes (pasta ou arquivos, escolhendo o tópico pai) e dentro de um deck (acrescenta a ele).
- **Repetidos:** pulados. Mesma frente no mesmo deck, sem diferenciar maiúsculas e espaços extras; o progresso dos antigos fica intacto.
- **PDFs** (apostilas do InDesign) ficam de fora: são listados como ignorados. O lugar deles é nos anexos, que seguem adiados.

## Implementação
- **Leitura no navegador** (`frontend/src/features/card-import/parse.ts`): o servidor recebe só os cartões já lidos.
  - `P:`/`R:`: aceita `;` no lugar de `:` (há um `R;` em `devops-01.txt`), CRLF, BOM, respostas em várias linhas e um título solto antes da primeira pergunta (`GOVERNANÇA DE TEC.`).
  - Anki: cabeçalho `#separator:`, `#html:true` (HTML vira texto: `<br>` e `</div>` viram quebra de linha; entidades decodificadas), colunas extras `#guid/#notetype/#deck/#tags column:` descartadas, campos entre aspas com quebra de linha. Sem cabeçalho, vale texto separado por tab.
  - O que não vira cartão aparece na prévia com arquivo e linha.
  - Conferido com os arquivos reais: 10 `.txt`, **151 cartões em 6 decks, nenhum problema**; 12 PDFs ignorados.
- **Backend** (`modules/card-import/`):
  - `POST /api/v1/import/cards` `{ parentId, dryRun, groups: [{ topics, deck, cards }] }`: cria ou reaproveita, pelo nome (sem diferenciar maiúsculas), tópicos (não arquivados) e decks, e acrescenta os cartões no estado “novo”.
  - `POST /api/v1/items/:deckId/cards/import` `{ dryRun, cards }`: acrescenta a um deck existente.
  - Tudo numa transação. A **prévia** (`dryRun`) roda o mesmo código e desfaz a transação no fim, então conta exatamente o que a importação faria (tópicos e decks novos, cartões novos e repetidos).
  - Teto do corpo: 4 MB (o limite da Vercel é 4,5 MB); até 20 000 cartões por envio. Sem sessão, o corpo nem é lido.
  - Importar não gera eventos (não dá XP), igual a criar carta à mão.
- **Frontend:**
  - Ajustes: seção “Importar cartões”, com o tópico pai (raiz por padrão), “Escolher pasta” e “Escolher arquivos”, prévia por deck e confirmação.
  - Deck: “Importar cartões de arquivo”, logo acima de “Cartas novas por dia”.
- Script de capturas: telas `importar-cartoes` e `deck-importar`, com uma pasta de exemplo criada na hora.

## Resultado (2026-12-10)
- Backend: **158 testes passando** (`card-import.spec.ts`: prévia sem gravar, criação de tópicos e decks com `path`, reaproveitar pelo nome, repetidos dentro do próprio envio, deck existente, outro usuário, validação, sessão). Typecheck ok.
- Frontend: **153 testes passando** (`parse.test.ts`, `CardImport.test.tsx`). Typecheck, lint e build ok. `npx vercel build --prod` ok.
- **Visto em captura** (desktop 1920 px e celular 360 px): prévia com caminho, deck novo, trecho com problema e PDF ignorado; no deck, “1 novo, 1 já existiam”.

## Pendências
- Não testado pelo dono no navegador com a pasta `TCE-GO` e a exportação real do Anki.
- Os nomes vêm das pastas como estão (`Governanca-Tec`, `Leg-Aplic-Tec-Info`). Dá para renomear depois, mas **uma nova importação procura pelo nome da pasta**: se o tópico ou deck for renomeado, ela cria outro. Para reimportar depois de renomear, use o botão de dentro do deck.
- “Escolher pasta” depende de o navegador permitir escolher pastas. No celular costuma não funcionar; lá, use “Escolher arquivos”.
- A coluna `#deck` do Anki é descartada: um arquivo com vários decks do Anki vira um deck só.
