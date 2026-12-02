# 022 — Fase 3: 2FA na interface e redefinição de senha

Data: 2026-12-02

## Decisões do dono
Recuperação de senha por script local, sem e-mail.

## Implementação
- Ajustes: ativar (senha → QR/chave e códigos reserva → código) e desativar o 2FA. QR com a biblioteca `qrcode`, carregada sob demanda.
- Login: opção de usar um código reserva.
- `npm run user:password -- <email> [--sem-2fa]`: pergunta a nova senha, encerra as sessões e, com `--sem-2fa`, desliga o 2FA (autenticador perdido).
- `seguranca.md` regra 5 atualizada.

## Pendências
- Conferir no navegador com um autenticador de verdade, inclusive um código reserva.
- O script pergunta a senha com eco na tela; com PGlite, o backend precisa estar parado.
