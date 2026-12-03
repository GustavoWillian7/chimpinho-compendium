# 036 — Fase 4: Log e toasts

## Decisões (do dono, 2026-12-03)
- Log em página própria `/log`, aberta por um cartão no Perfil.
- Aba Checklist: resumo de hoje (cartas pendentes, objetivos das metas diárias, XP do dia).
- Toasts só para marcos: conquista, medalha e nível. Sem push.

## Resultado
- `GET /api/v1/history`: marcos derivados dos eventos (`history.ts`). Sem migração.
- Toasts conferidos a cada troca de tela; o já visto fica no navegador (`localStorage`).

## Pendências
- Publicado a pedido do dono (2026-12-03). Teste à mão e 360 px não confirmados.
- Medalhas de metas apagadas somem do histórico; as datas seguem as regras atuais.
