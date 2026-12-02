# 020 — Fase 3: exportar e importar

Data: 2026-12-02

## Objetivo
Backup e portabilidade (regra 10 de `dados.md`).

## Decisões do dono
- JSON completo (reimportável) e Markdown em .zip.
- Importar **mescla sem sobrescrever**: só entra o que não existe mais.

## Implementação
- `GET /api/v1/export` (JSON `version: 1`), `GET /api/v1/export/markdown` (.zip, `fflate`), `POST /api/v1/import` (até 30 MB).
- Backup: tópicos, items, cartas (com o agendamento), tags, eventos de atividade e fuso. **Fora:** lixeira, anexos e histórico de versões.
- Importação pelo id: o que existe fica como está; o que está na lixeira não volta (a tela avisa); novos vão para o fim da lista; `path` recalculado; tudo numa transação.
- Ids de outro usuário são ignorados, inclusive como pai de algo novo.
- Frontend: aba "Ajustes" (`/settings`), seção de dados.

## Pendências
- Conferir no navegador (baixar os dois arquivos e importar).
- Anexos não entram no backup; rever quando houver a UI de anexos.
