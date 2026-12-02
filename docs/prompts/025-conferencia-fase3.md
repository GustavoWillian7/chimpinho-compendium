# 025 — Conferência da Fase 3

Data: 2026-12-02

## Resultado (dono, no navegador)
Os cinco blocos deram certo: criação rápida, lixeira, exportar/importar, histórico e 2FA.

## O que apareceu
- **"Sair" não saía na hora** (só ao trocar de tela): `qc.clear()` removia a sessão sem avisar a tela. Corrigido, com teste em `Shell.test.tsx`.
- **2FA não pedia código:** a ativação não tinha sido confirmada. Não era erro.
- **Código reserva "inválido":** foi digitado no campo do autenticador; a opção "Usar um código reserva" passou despercebida. O backend ganhou um teste desse login.
- Banco local corrompido antes dos testes: ver `024-erro-banco-local.md`.

## Pendências
- Deixar mais visível a opção de código reserva no login (hoje é um link discreto).
- O passo do `npm run user:password` não foi relatado em separado.
- Mobile (360 px) e PWA offline continuam sem conferência.
