# 030 — Banco no Neon

Data: 2026-12-02. Sem mudança de código.

- Projeto criado no Neon; `DATABASE_URL` colada no `backend/.env` (fora do git).
- O assistente de configuração do Neon (CLI, `neon init`/`deploy`) foi pulado: o app já usa `pg` + Drizzle.
- `npm run user:create` criou o usuário; o dono entrou no app e viu as tabelas no painel.

## Falta conferir
- Dados persistem depois de reiniciar o backend.
- 2FA reativado no usuário novo, se for usar.
