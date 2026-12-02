# 024 — Erro: banco local (PGlite) não abria

Data: 2026-12-02

## Sintoma
Backend caía na subida em `CREATE SCHEMA IF NOT EXISTS "drizzle"` com `RuntimeError: Aborted()`.

## Causa
Com `debug: 1`: `PANIC: could not locate a valid checkpoint record`. Banco corrompido; última gravação em 2026-12-01 15:26. Causa provável (não comprovada): processo encerrado sem fechar o banco, ou queda da máquina.

## Solução
- Dados eram só de teste (confirmado pelo dono): banco movido para `Documents/chimpinho-banco-corrompido-2026-12-02`; um novo é criado na próxima subida.
- `server.ts` passa a fechar o servidor e o banco em SIGINT, SIGTERM, SIGHUP e SIGBREAK.

## Limites
- O encerramento limpo não foi testado no Windows. Não cobre processo morto à força nem queda de energia.
- Antes de usar com dados de verdade: baixar o backup JSON com frequência ou migrar para o Neon.
