# Plano de ajuste das telas

> Este arquivo é o plano de trabalho. As telas JÁ FORAM CRIADAS. O objetivo é **corrigir e refinar** o que existe para ficar fiel às imagens de referência, **não recriar do zero**.
> Uso pessoal, não comercial. As referências servem só como guia visual.

---

## 0. Como usar este plano (leia antes de agir)

1. Leia este arquivo inteiro antes de mexer em qualquer código.
2. Siga as fases na ordem. Não pule a Fase 0 (auditoria).
3. Trabalhe **uma tela e um componente por vez**.
4. Depois de cada ajuste, gere screenshot, compare com a referência e só então siga em frente.
5. Atualize os checkboxes deste arquivo conforme avançar (`[ ]` → `[x]`).
6. Se algo no plano estiver ambíguo ou conflitar com o código existente, **pare e pergunte** em vez de adivinhar.

## 1. Regras (o que pode e o que não pode)

**Pode:**
- Alterar HTML/CSS/SVG, tamanhos, cores, fontes, espaçamentos, texturas e estrutura visual dos componentes.
- Criar variáveis/tokens de design (cores, fontes, espaçamentos) para centralizar o estilo.
- Substituir um componente visual inteiro se ele estiver estruturalmente errado (ex.: roda feita com CSS que deveria ser SVG), mantendo a mesma interface (props/eventos).

**Não pode:**
- Reescrever o projeto ou as telas do zero.
- Mudar lógica, rotas, estado ou dados, salvo se for indispensável e avisado antes.
- Copiar assets originais protegidos (ícones, texturas, fontes proprietárias). Usar ícones próprios, SVGs livres ou fontes do Google Fonts.
- Declarar uma tela "pronta" sem screenshot comparado com a referência.

## 2. Inventário: telas e referências

> Preencha antes de começar. Uma linha por tela.

| # | Tela / Modal | Arquivo(s) no projeto | Imagem de referência | Viewport | Status |
|---|---|---|---|---|---|
| 1 | Menu principal | `frontend/src/app/Shell.tsx` | `pause-menu.png` | 1920×1080 e 360×800 | [ ] |
| 2 | Índice de tópicos | `features/tree/TreePage.tsx` | `map-index.png` | idem | [ ] |
| 3 | Página do tópico | `features/notes/TopicPage.tsx` | `animal-info.jpg` | idem | [ ] |
| 4 | Roda de criação | `features/quick-create/QuickCreate.tsx` | `weapon-wheel.png` | idem | [ ] |

**Pastas (ajustadas ao projeto):**
- `docs/references/rdr2/`: referências (fora do git)
- `screenshots/atual/`: capturas geradas (fora do git)
- `docs/design/auditoria.md`: diferenças (Fase 0)
- `docs/design/spec.md`: medidas (Fase 1)

**Decisões do dono (2026-12-02), que prevalecem sobre o texto abaixo:**
- Comparação **lado a lado**, sem diff de pixels nem overlay (os conteúdos são diferentes).
- Layout **responsivo**, sem palco fixo de 1920×1080.
- Primeira rodada: só as quatro telas acima.
- Capturas num ambiente descartável: `npm run screenshot` em `frontend/`.

## 3. Setup de verificação (fazer uma vez)

- [x] Instalar/confirmar Playwright (ou Puppeteer) no projeto.
- [x] Criar `scripts/screenshot.(js|py)` que:
  - recebe a rota/tela como argumento;
  - abre com viewport **igual ao da referência** (ex.: 1920×1080);
  - espera fontes e imagens carregarem;
  - salva em `screenshots/atual/<tela>.png`.
- [ ] Criar `scripts/compare.(js|py)` que, para uma tela:
  - gera diff de pixels (`pixelmatch` ou `ImageMagick compare`) em `screenshots/diff/<tela>-diff.png`;
  - gera overlay com 50% de opacidade em `screenshots/diff/<tela>-overlay.png`;
  - imprime a % de pixels diferentes.
- [x] Rodar uma vez em uma tela para validar que o fluxo funciona.

## 4. Fase 0: Auditoria (sem alterar código)

Para **cada tela** do inventário:

- [x] Gerar o screenshot atual.
- [x] Abrir referência e screenshot, e comparar região por região (cortar e ampliar áreas pequenas).
- [x] Registrar em `docs/AUDITORIA.md` cada diferença, neste formato:

```
Tela: <nome>
Componente: <ex.: roda, painel central, cabeçalho>
Diferença: <o que está diferente, de forma objetiva>
Atual → Esperado: <valor ou descrição, com medida quando possível>
Prioridade: Alta | Média | Baixa
```

- [x] Priorizar: primeiro estrutura/layout, depois cores/tipografia, por último textura/detalhes.
- [ ] **Parar e apresentar o resumo da auditoria** antes de ir para a Fase 1.

## 5. Fase 1: Spec de medidas

Extrair das referências, com script (PIL/ImageMagick) em vez de estimar a olho, e registrar em `docs/SPEC.md`:

- [ ] **Paleta**: cores exatas por amostragem de pixels (fundo, texto, destaque, bordas, estados).
- [ ] **Posição e tamanho** de cada elemento principal, em px, no viewport da referência.
- [ ] **Tipografia**: tamanhos, peso, espaçamento entre letras, capitalização (ex.: versalete). Testar 2 a 3 fontes candidatas do Google Fonts e escolher a mais próxima visualmente.
- [ ] **Geometria** (para elementos circulares/radiais): raio externo/interno, ângulo de cada fatia, espaçamento entre fatias, centro.
- [ ] **Efeitos**: sombras, blur, opacidades, textura de borda/pincelada, vinheta.

## 6. Fase 2: Ajustes globais (tokens)

- [ ] Criar/atualizar variáveis (CSS custom properties ou tema) com a paleta, fontes e espaçamentos da SPEC.
- [ ] Trocar valores soltos no código por esses tokens.
- [ ] Definir o palco fixo (ex.: 1920×1080) com `transform: scale()` para manter proporção em outros tamanhos.
- [ ] Screenshot de todas as telas para garantir que nada quebrou.

## 7. Fase 3: Ajustes por tela e componente

Repetir este bloco para **cada tela**, e dentro dela, **um componente por vez**:

**Tela: ______________**

- [ ] Componente A: ______ (corrigir conforme AUDITORIA + SPEC)
- [ ] Componente B: ______
- [ ] Componente C: ______
- [ ] Ajuste fino de texturas/efeitos
- [ ] Comparação final da tela inteira (diff + overlay)

**Dicas técnicas por tipo de elemento:**
- Elementos radiais/circulares: SVG com `<path>` de arcos calculados por trigonometria, não `border-radius`/`clip-path` em CSS.
- Aspecto de pincelada, papel sujo ou borda irregular: filtros SVG (`feTurbulence` + `feDisplacementMap`) ou textura PNG como máscara.
- Fundo: usar placeholder (gradiente, blur, imagem desfocada) em vez de tentar reproduzir a cena.
- Ícones: próprios ou livres, com fidelidade focada em estilo, proporção e posição.

## 8. Protocolo de iteração (para cada ajuste)

1. Alterar **um** componente.
2. `screenshot` → `compare`.
3. Olhar o diff/overlay, listar o que ainda difere e corrigir.
4. Repetir até as diferenças visíveis serem mínimas (**máximo de 5 rodadas por componente**).
5. Se após 5 rodadas ainda não estiver bom, registrar o motivo em "Pendências" e seguir adiante.
6. Marcar o checkbox e anotar o que foi feito.

## 9. Critérios de aceite (por tela)

- [ ] Layout e proporções batem com a referência ao sobrepor com 50% de opacidade, sem deslocamentos visíveis.
- [ ] Cores dentro de uma tolerância visual imperceptível (conferidas por amostragem).
- [ ] Tipografia com o mesmo tamanho, peso, capitalização e espaçamento aparentes.
- [ ] Nenhuma lógica, rota ou estado foi quebrado.
- [ ] Sem erros no console.
- [ ] Screenshot final salvo em `screenshots/atual/`.

## 10. Relatório ao final de cada tela

```
Tela: <nome>
Antes → Depois: <resumo do que mudou>
Diferença de pixels: <% antes → % depois>
Pendências: <o que não ficou igual e por quê>
Arquivos alterados: <lista>
```

## 11. Pendências e decisões

> Registrar aqui o que ficou de fora, o que foi aproximado e as decisões tomadas.

- _vazio por enquanto_

---

## Prompt para colar no Claude Code

```text
Já temos as telas criadas neste projeto. Montei um plano de ajuste em
PLANO-AJUSTE-TELAS.md e as imagens de referência estão em refs/.

O objetivo NÃO é recriar nada do zero: é corrigir e refinar as telas
existentes para ficarem fiéis às referências.

Faça o seguinte:
1. Leia o PLANO-AJUSTE-TELAS.md inteiro e siga as fases na ordem.
2. Comece pelo Setup de verificação (screenshot + comparação) e pela
   Fase 0 (auditoria). Não altere código antes de me mostrar o resumo
   da auditoria.
3. Depois da minha aprovação, siga com as Fases 1, 2 e 3, um componente
   por vez, sempre comparando screenshot com a referência.
4. Respeite as regras da seção 1 (não mudar lógica, não copiar assets
   protegidos) e atualize os checkboxes do plano conforme avançar.
5. Se algo estiver ambíguo, pare e pergunte.
```
