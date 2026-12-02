# 019 — Fase 3: lixeira

Data: 2026-12-02

## Objetivo
Dar tela ao soft delete que já existia: listar, restaurar e apagar de vez.

## Decisões do dono
- Ordem da Fase 3: **dados primeiro** (lixeira, exportar/importar, histórico de versões), depois 2FA e senha, por último a roda de criação.
- Lixeira: 30 dias; restaurar um tópico traz o que foi apagado junto; dá para apagar antes à mão.
- Exportar/importar (próxima etapa): JSON completo (reimportável) + Markdown em .zip.
- Recuperação de senha: script local, sem e-mail.

## Implementação
- Coluna `trash_id` em `nodes` e `items`: id do tópico cuja exclusão levou o registro. Migração `0008`; a `0009` agrupa o que já estava apagado (pode juntar exclusões separadas feitas antes da lixeira).
- Módulo `trash`: `GET /api/v1/trash`, `POST /api/v1/trash/:kind/:id/restore`, `DELETE /api/v1/trash/:kind/:id`, `DELETE /api/v1/trash`. `kind`: `node`, `item`, `card`.
- Aparecem na lista: tópicos apagados (a raiz de cada exclusão), items apagados sozinhos e cartas apagadas de decks vivos.
- Restaurar algo cujo tópico está na lixeira responde 409; a tela diz qual restaurar antes.
- Tópicos e items restaurados vão para o fim da lista, com o `path` recalculado.
- Mover um tópico passou a atualizar também o `path` dos descendentes apagados.
- Apagar de vez um tópico leva tudo dentro dele, inclusive o apagado antes. Arquivos de anexos são removidos do armazenamento antes dos registros.
- A limpeza dos 30 dias roda quando a lixeira é aberta (não há agendador).
- Frontend: aba "Lixeira" (`/trash`); as confirmações de apagar avisam que dá para restaurar por 30 dias.

## Resultado
- Backend: `typecheck` e **107 testes**.
- Frontend: `lint`, `typecheck`, `build` e **75 testes**.
- **Não conferido no navegador.**

## Pendências
- Conferir no navegador (desktop e mobile).
- Sem agendador, quem não abre a lixeira mantém os registros além dos 30 dias.
- Anexos apagados sozinhos não aparecem na lixeira (ainda não há UI de anexos); são purgados após 30 dias.
- Notado no caminho, não corrigido: `POST /nodes/:id/move` com `parentId: null` mantém o pai atual em vez de mover para a raiz.
