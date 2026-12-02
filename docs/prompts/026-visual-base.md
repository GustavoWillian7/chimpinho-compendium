# 026 — Ajuste visual: base comum

Data: 2026-12-02. Spec aprovada em `docs/design/spec.md`.

## Feito
- Cores e fontes novas nos tokens; editor de notas mantém as fontes anteriores.
- Grão e vinheta no fundo.
- Ícones próprios em SVG (`components/Icon.tsx`) no lugar dos caracteres.
- Botão secundário sem caixa, em versalete.
- Classes `.ink-panel` (borda irregular, com `InkFilter`) e `.title-frame` (moldura).

## Verificação
Typecheck, lint, 82 testes e build passaram; capturas geradas. Falta o dono conferir no navegador.

## Pendências
- `.ink-panel` ainda não é usada em nenhuma tela; entra junto com as telas.
- `.title-frame` só no modal de confirmação (não capturado).
- Cantos ornamentados da moldura ficam para o índice de tópicos.
- Celular: nomes cortados e botões em três linhas (resolver na página do tópico).
