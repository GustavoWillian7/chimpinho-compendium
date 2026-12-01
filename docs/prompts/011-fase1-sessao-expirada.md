# 011 — Fase 1: sessão expirada no meio do uso

Data: 2026-12-01

## Objetivo
Tratar um 401 em qualquer chamada da API: voltar ao login sem perder o que estava sendo escrito e, depois de entrar, voltar à mesma página.

## Decisões
1. **Gancho único no cliente** (`lib/api.ts`, `setUnauthorizedHandler`): todo 401 fora de `/api/auth/*` aciona o handler. As rotas de auth ficam de fora porque respondem 401 por senha errada, código TOTP inválido etc.
2. **`expireSession`** (`features/auth/useSession.ts`): só age se havia sessão conhecida (primeira visita e logout não contam como expiração). Remove do cache tudo o que não é a sessão e põe a sessão como `null`; o `Shell` redireciona.
3. **Volta à página:** o `Shell` manda `state.from` (caminho + query) para `/login`; o login aceita só caminhos internos (`/x`, nunca `//x`).
4. **Aviso no login:** "Sua sessão expirou…" enquanto a flag estiver ligada; ela é limpa quando a sessão volta.
5. **Rascunho da nota** (`features/notes/drafts.ts`): o pendente do autosave é gravado no **`sessionStorage`** (só esta aba, some ao fechá-la) a cada edição e removido quando o servidor confirma. Ao abrir a nota, um rascunho existente tem prioridade sobre a versão buscada e é reenviado na hora. Não vai para o `localStorage`, para não deixar texto de nota no aparelho depois de fechar a aba.
6. Isso também cobre a pendência do 008: "se o salvamento falhar e o usuário sair da página, o pendente se perde". Agora ele fica no rascunho até a próxima abertura da nota, na mesma aba.

## Resultado
- `typecheck`, `lint` e `build` passam; **15 testes** (1 novo, `features/auth/sessionExpiry.test.tsx`: a sessão expira com a nota aberta, a edição vira rascunho, aparece o aviso no login e, depois de entrar, a nota reabre com o rascunho aplicado e salvo).
- **Não verificado no navegador.** Para conferir à mão: abrir uma nota, apagar o cookie de sessão nas DevTools, editar, entrar de novo e conferir que o texto voltou e foi salvo.

## Pendências
- Rascunho não compara versões: se a mesma nota for editada em outro aparelho enquanto há um rascunho aqui, o rascunho sobrescreve. Aceitável com um usuário; rever junto com sincronização/offline (Fase 5).
- Logout com alteração pendente: o envio falha (401) e o texto fica como rascunho na aba; é reaplicado se a mesma pessoa abrir a nota de novo antes de fechar a aba.
