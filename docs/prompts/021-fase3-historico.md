# 021 — Fase 3: histórico de versões

Data: 2026-12-02

## Decisões do dono
Só notas; versão automática no máximo a cada 10 minutos de edição, até 50 por nota; ver e restaurar.

## Implementação
- Tabela `item_versions` (migração `0010`), apagada em cascata com o item.
- Antes de uma edição que muda título ou conteúdo, guarda o estado anterior. Nota ainda vazia não gera versão.
- `GET /api/v1/items/:id/versions`, `GET .../:versionId` (texto puro), `POST .../:versionId/restore`.
- Restaurar guarda o estado atual como versão antes, sem esperar o intervalo.
- Frontend: botão "Histórico" na nota; a prévia é em texto puro, sem formatação.

## Pendências
- Conferir no navegador.
- Versões não entram no backup JSON.
