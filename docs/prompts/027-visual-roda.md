# 027 — Ajuste visual: roda de criação

Data: 2026-12-02.

## Feito
- Anel de 5 fatias em SVG, solto sobre o fundo desfocado e sem cor.
- Arco vermelho na opção focada; disco central com nome e descrição; faixa "Criar".
- Passar o mouse foca a fatia; teclas 1–5, Tab e Esc continuam.
- Corrigido: no modo estrito (dev) o foco voltava ao botão "+" ao abrir a roda.

## Verificação
Typecheck, lint, 83 testes e capturas (1920 e 360 px). Falta o dono conferir no navegador.

## Pendências
- Como o app é preto, o fundo quase não aparece atrás da roda (na referência é uma cena clara).
