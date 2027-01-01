# Publicar no Netlify + Supabase

Arquitetura: o site (React) é estático na Netlify; a API Express roda como **Netlify Function**
(`api/functions/server.ts`, rota `/api/*`); o banco é o Postgres do **Supabase**; as fotos vão para o **Supabase Storage**.

## 0. Projeto Supabase separado (importante)

O projeto `REF` já é usado pelo **Minhas-Terapias**, e os dois apps têm uma tabela `users` com colunas
diferentes. Rodar o `drizzle-kit push --force` do Festas nele **alteraria ou apagaria dados** do Minhas-Terapias.
Crie um segundo projeto no Supabase (o plano gratuito permite 2) só para o Festas-Personalizados e use os dados dele
nos passos abaixo (troque `REF` pelo ref do novo projeto). O modelo das variáveis está em `.env.netlify`.

## 1. Supabase

1. **Troque a senha do banco** (Project Settings → Database → Reset database password). A senha atual foi colada em
   conversa e deve ser considerada exposta.
2. Em **Connect → Connection pooler**, copie a string do **Session pooler** (porta 5432) ou **Transaction pooler** (porta 6543):

   ```
   postgresql://postgres.REF:[SENHA]@aws-0-[REGIAO].pooler.supabase.com:6543/postgres
   ```

   Não use a "Direct connection" (`db.REF.supabase.co`): ela só responde por IPv6, e a Netlify
   (AWS Lambda) e muitas redes domésticas só têm IPv4. Se a senha tiver caracteres especiais (`! @ # / :`),
   codifique-os na URL (`!` → `%21`, `@` → `%40`).
3. Em **Project Settings → API**, anote a **Project URL** (`https://REF.supabase.co`) e a
   chave **service_role** (secreta, só no servidor).

## 2. Criar as tabelas no Supabase (uma vez, do seu computador)

Passe a URL só naquela janela do PowerShell, sem gravá-la em arquivo:

```powershell
$env:DATABASE_URL = "postgresql://postgres.REF:SENHA@aws-0-REGIAO.pooler.supabase.com:5432/postgres"
cd api
node ./node_modules/drizzle-kit/bin.cjs push --force
npx tsx src/seed.ts        # cria as ocasiões
```

Use a porta 5432 (Session pooler) para o `push`; o `drizzle-kit` não funciona bem no Transaction pooler (6543).
Rode esses comandos direto, não via `pnpm db:push`, que carrega o `.env` local.

## 3. Netlify

1. Envie o projeto ao GitHub (a pasta `Festas-Personalizados` como raiz do repositório; `dados/`, `.env` e `node_modules` já estão ignorados).
2. Netlify → **Add new site → Import from Git**. O `netlify.toml` já define build, pasta publicada (`web/dist`),
   a function e os redirects. Se o repositório for a pasta acima desta, defina *Base directory* = `Festas-Personalizados`.
3. **Site configuration → Environment variables**:

   | Variável | Valor |
   | --- | --- |
   | `DATABASE_URL` | string do pooler do Supabase (passo 1) |
   | `JWT_SECRET` | texto longo e aleatório (obrigatório; sem ele a API não sobe) |
   | `SUPABASE_URL` | `https://REF.supabase.co` |
   | `SUPABASE_SERVICE_ROLE_KEY` | chave `service_role` |
   | `BUSINESS_NAME`, `WHATSAPP_NUMBER`, `INSTAGRAM_USER` | como no `.env.example` |

4. Faça o deploy. No primeiro acesso, crie o seu login.
5. **Mudou alguma variável? Faça um novo deploy.** A function continua com os valores do deploy em que foi publicada.
   Sintoma típico: o site abre, `/api/healthz` responde, mas `/api/auth/status` dá erro 500 e o log da function mostra
   `ENOTFOUND` com o endereço antigo do banco.

## Observações

- Fotos grandes são reduzidas no navegador (máx. 1600 px) antes do envio, por causa do limite de ~6 MB de corpo das Netlify Functions.
- Fotos já cadastradas localmente (`/uploads/...`) não migram sozinhas: reenvie-as pelo painel.
- Os dados do banco local não vão para o Supabase automaticamente. Para copiar: `pg_dump --data-only` do local e `psql` no Supabase (após o passo 2).
- O limite de 5 pedidos/hora por IP na vitrine é guardado na memória da function; é um freio básico, não garantia.
- Rodar localmente continua igual (`iniciar.bat`); as novas variáveis são opcionais.
