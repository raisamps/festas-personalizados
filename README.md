# MS Bespoke

App de gestão do ateliê **MS Bespoke** (MS = Martinez Spadacini), que faz projetos sob medida
com costura, bordado, encadernação e hot stamping.

- **Foco principal:** eventos de alto padrão.
- **Foco secundário:** festas e ocasiões (batizado, formatura, Natal etc.).

Identidade visual baseada no manual de posicionamento enviado (paleta branco, baunilha, lilás,
rosinha e vinho). A paleta e o texto da marca ainda podem mudar quando a identidade for fechada.

## O que já faz

| Módulo | O que faz |
| --- | --- |
| Estoque | Insumos com unidade, custo, mínimo e fornecedor. Entradas, ajustes e histórico de movimentos. Alerta de estoque baixo. |
| Ficha técnica | Cada produto lista os insumos por unidade, a máquina usada, o tempo e o valor da sua hora. O custo e a margem são calculados na hora. |
| Pedidos | Orçamento, aprovado, produção, pronto, entregue, cancelado. Itens do catálogo ou avulsos, desconto, data da festa e da entrega. |
| Baixa de estoque | Ao entrar em produção, o estoque é baixado pela ficha técnica. Ao voltar para orçamento/aprovado ou cancelar, é estornado. Se faltar insumo, o app avisa. |
| Financeiro | Receitas e despesas, saldo, gráfico por mês e valor a receber. Sinal e pagamentos de pedidos viram receita automaticamente. |
| Calendário | Entregas e festas dos pedidos abertos, mais compromissos manuais. |
| Cadastros | Máquinas (com custo por hora), ocasiões (cada uma numa linha da vitrine) e clientes. |
| Vitrine | Site público em `/loja`, sem login: linhas, ocasiões, catálogo com fotos e formulário de orçamento. Cada pedido chega no painel como orçamento, com cliente e itens. Não mostra preço nem custo. |

## Como rodar

Requisitos: Node 24 e pnpm.

Dê dois cliques em `iniciar.bat`. Ele sobe o banco, cria as tabelas, compila o site e abre
`http://localhost:3100`. No primeiro acesso, crie o seu login.

Ou, manualmente:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\banco.ps1   # banco local (porta 54330) e .env
pnpm install --ignore-scripts
pnpm db:push        # cria as tabelas
pnpm db:seed        # cria as ocasiões (use -- --demo no api para dados de exemplo)
pnpm --filter @festas/web run build
pnpm --filter @festas/api run start      # app em http://localhost:3100
```

Para desenvolver com recarga automática: `pnpm dev:api` e `pnpm dev:web` (site em `http://localhost:5180`).

Se o PowerShell bloquear o `pnpm`, use `pnpm.cmd`.

O banco reaproveita os binários do Postgres portátil de `Minhas-Terapias`. Para outro local,
defina a variável de ambiente `PG_BIN`.

## Estrutura

```
api/   Express 5 + Drizzle + Postgres (src/db/schema.ts tem as tabelas)
web/   React + Vite (src/pages tem as telas)
scripts/banco.ps1     sobe o Postgres local e gera o .env
scripts/teste-api.ps1 teste de ponta a ponta da API (precisa de um banco vazio e da API no ar)
```

## Trocar o nome da empresa

Edite `BUSINESS_NAME` no `.env` e reinicie a API.

## Vitrine

Abra `http://localhost:3100/loja`. No `.env`, `WHATSAPP_NUMBER` (com DDI e DDD, ex.: `5516999999999`)
e `INSTAGRAM_USER` ligam os botões de contato; sem eles, os botões não aparecem.
Um produto só aparece na vitrine se estiver marcado como "Ativo no catálogo". Sem ocasião, ele aparece só em "Tudo".
O formulário aceita até 5 pedidos por hora por endereço de IP, para evitar spam.

## Próximos passos

1. Cadastrar o custo por hora das máquinas.
2. Cadastrar o catálogo, produto a produto, com fotos novas sobre fundo contrastante.
3. Preencher `WHATSAPP_NUMBER` e `INSTAGRAM_USER` e publicar a vitrine num endereço público.
