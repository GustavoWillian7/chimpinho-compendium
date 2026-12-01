# 012 — Fase 1: CI

Data: 2026-12-01

## Objetivo
Rodar as verificações automaticamente a cada push na `main` e em pull requests.

## Decisões
- **GitHub Actions** (`.github/workflows/ci.yml`), dois jobs em paralelo:
  - `backend`: `npm ci`, `typecheck`, `test`.
  - `frontend`: `npm ci`, `lint`, `typecheck`, `test`, `build`.
- **Node 22** na CI (o local ainda está no 20.18; Vite 6 e jsdom 26 funcionam nos dois).
- **Sem segredos:** os testes do backend usam PGlite e montam o próprio `env`; anexos ficam desligados (503) ou usam storage falso.
- `permissions: contents: read` e `concurrency` cancelando execuções antigas do mesmo ref.
- **Testes do backend em sequência** (`backend/vitest.config.ts`, `fileParallelism: false`): em paralelo, os 7 arquivos sobem PGlite e fazem hash de senha ao mesmo tempo e 5 deles estouravam o `beforeAll` (10 s). Em sequência: 67 testes em ~16 s, contra ~33 s com falhas.
- Backend não tem ESLint; fica fora da CI até existir.

## Resultado
- Local: backend `typecheck` + 67 testes; frontend `lint`, `typecheck`, 15 testes e `build` passam.
- **CI ainda não rodou no GitHub** (depende do push).

## Pendências
- Conferir a primeira execução no GitHub (aba Actions).
- `npm audit` na CI (regra 17 de segurança): adiado, porque as 4 *moderate* conhecidas do `drizzle-kit` (só dev) quebrariam o job; avaliar `npm audit --omit=dev`.
- ESLint no backend.
