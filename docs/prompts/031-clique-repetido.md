# 031 — Clique repetido e aviso de operação em andamento

Data: 2026-12-02. Relatado pelo dono usando o Neon.

## Problemas
- Clicar várias vezes em "Salvar" criava vários tópicos.
- Apagar demorava ~3 s sem nenhum sinal na tela.

## Feito
- Botão Salvar da árvore desabilitado enquanto envia.
- `lib/api.ts`: escrita idêntica à última pendente na mesma rota reaproveita a resposta.
- Indicador "Processando…" (aparece após 250 ms) e "Apagando…" na linha de tópico e de item.

## Limites
A proteção é no navegador; o servidor não usa chave de idempotência. A lentidão em si não foi investigada.
