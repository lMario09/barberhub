# BarberHub

Plataforma para gerenciamento de barbearias, construída com uma API REST em Node.js/TypeScript e um frontend em React. O projeto oferece áreas públicas e administrativas separadas por perfil, com autenticação por JWT e persistência em PostgreSQL.

## Visão geral

BarberHub é organizado em três experiências:

- **Clientes:** consultam barbearias ativas, serviços, produtos, horários e contatos e agendam um horário direto na página pública da barbearia, sem criar conta.
- **Barbearias:** autenticam-se para gerenciar serviços, produtos, horários semanais, agendamentos, cortes realizados, relatório mensal, link próprio, logo, fotos de produtos e contatos públicos.
- **Administradores:** gerenciam barbearias e acompanham indicadores gerais.

O banco inicia vazio. Não há seeds, dados fictícios ou usuários padrões. O primeiro administrador é criado por um script protegido por variáveis de ambiente.

## Principais funcionalidades

- Diretório público de barbearias ativas.
- Link próprio por barbearia em `/b/:slug` (e compatibilidade em `/barbearia/:identifier`), com logo, serviços, produtos com foto, horários de atendimento, agendamento online e contatos.
- Agendamento público sem login: o cliente escolhe serviço, dia e um horário livre da grade semanal e informa nome e telefone/WhatsApp opcional. O backend valida a grade, o serviço da barbearia e impede conflitos de horário.
- Painel da barbearia com abas de Serviços, Produtos, Horários, Agendamentos, Cortes, Relatório Mensal e Link & Contatos.
- Agendamentos com status `PENDENTE`, `CONCLUIDO` e `CANCELADO`. Concluir um agendamento gera automaticamente o corte correspondente; cancelar libera o horário na página pública.
- Registro de cortes realizados (manual ou vinculado a um agendamento), com valor em centavos, data/hora, serviço, observação e edição/exclusão.
- Relatório mensal por `AAAA-MM` com quantidade de cortes, valor total em reais e exportação em CSV.
- Upload de logo da barbearia e foto de produtos para o Supabase Storage, com validação de tipo e tamanho.
- Contatos públicos (telefone/WhatsApp e Instagram) exibidos na página pública apenas quando preenchidos.
- Login único com redirecionamento por perfil.
- Gestão de serviços e produtos por barbearia.
- Configuração semanal de horários.
- Cadastro, edição, ativação, desativação e exclusão de barbearias.
- Controle de acesso por perfil, isolamento entre barbearias e validação de dados de entrada.
- RLS habilitado no schema PostgreSQL, com acesso pela API.

## Tecnologias

**Backend**

- Node.js e TypeScript
- Express 5
- PostgreSQL
- JWT e bcrypt
- Zod
- Multer para upload em memória
- Helmet e CORS
- Integração REST com Supabase Storage para imagens

**Frontend**

- React 19
- Vite
- React Router
- Tailwind CSS 4
- TypeScript

**Infraestrutura**

- npm Workspaces
- PostgreSQL local ou gerenciado (Supabase)
- Supabase Storage (bucket público para logo e fotos de produtos)
- Docker opcional para PostgreSQL local

## Estrutura do projeto

```text
.
├── src/
│   ├── server/         # API REST e scripts administrativos
│   └── client/         # Aplicação React
├── sql/
│   └── schema.sql      # Schema PostgreSQL
├── package.json        # Dependências e scripts unificados
├── tsconfig.server.json
├── tsconfig.client.json
├── vite.config.ts
├── .env.example
└── package-lock.json
```

## Pré-requisitos

- Node.js **20.19.0 ou superior**
- npm
- PostgreSQL **14 ou superior**, ou um projeto Supabase
- Docker opcional para executar PostgreSQL localmente

## Configuração local

### 1. Instalar dependências

Na raiz do projeto:

```bash
npm install
```

### 2. Configurar a API

```bash
# Linux/macOS
cp .env.example .env

# Windows PowerShell
Copy-Item .env.example .env
```

Preencha `.env`:

```env
PORT=3333
WEB_ORIGIN=http://localhost:5173
DATABASE_URL=postgresql://postgres:barbearia@localhost:5432/barbearia
DATABASE_SSL=false
JWT_SECRET=

# Necessárias para upload de logo e fotos de produtos
# Use a chave secreta do servidor (sb_secret_...), nunca a chave pública/anon.
SUPABASE_URL=
SUPABASE_SECRET_KEY=
SUPABASE_STORAGE_BUCKET=barberhub
```

Gere uma chave para `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Sem as variáveis do Supabase Storage, o restante do sistema funciona normalmente e os endpoints de upload respondem `503` com o código `UPLOAD_NOT_CONFIGURED`.

Para PostgreSQL com Docker:

```bash
docker run --name barbearia-db \
  -e POSTGRES_PASSWORD=barbearia \
  -e POSTGRES_DB=barbearia \
  -p 5432:5432 \
  -d postgres:17-alpine
```

Se a porta `5432` estiver ocupada, use `-p 5433:5432` e ajuste a porta em `DATABASE_URL`.

### 3. Inicializar o banco

```bash
npm run db:init
```

O schema pode ser aplicado novamente; é idempotente. Também é possível executar `sql/schema.sql` diretamente no SQL Editor do Supabase ou via `psql`.

### 4. Criar o primeiro administrador

Não existe senha padrão. Informe credenciais temporárias no momento da execução.

**Linux/macOS:**

```bash
ADMIN_EMAIL="voce@seudominio.com" \
ADMIN_PASSWORD="uma-senha-forte-com-8-ou-mais-caracteres" \
npm run create-admin
```

**Windows PowerShell:**

```powershell
$env:ADMIN_EMAIL="voce@seudominio.com"
$env:ADMIN_PASSWORD="uma-senha-forte-com-8-ou-mais-caracteres"
npm run create-admin
Remove-Item Env:ADMIN_PASSWORD
Remove-Item Env:ADMIN_EMAIL
```

O script não cria um novo administrador caso já exista um usuário com perfil `ADMIN`.

### 5. Iniciar o projeto

```bash
npm run dev
```

- Frontend: `http://localhost:5173`
- API: `http://localhost:3333`
- Health check: `http://localhost:3333/api/health`

No desenvolvimento, o Vite encaminha `/api` para a API; não é necessário configurar `VITE_API_URL`.

## Scripts disponíveis

Executados na raiz do projeto:

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia API e frontend |
| `npm run dev:server` | Inicia apenas a API |
| `npm run dev:client` | Inicia apenas o frontend |
| `npm run build` | Compila API e frontend |
| `npm run start:server` | Executa a API compilada |
| `npm run lint` | Executa lint do frontend e typecheck da API |
| `npm run typecheck` | Executa typecheck do frontend e da API |
| `npm run db:init` | Aplica `sql/schema.sql` |
| `npm run create-admin` | Cria o primeiro administrador |
| `npm run update-admin` | Atualiza e-mail e/ou senha do administrador |

## Rotas da aplicação

| Rota | Acesso |
| --- | --- |
| `/` | Diretório público de barbearias |
| `/b/:slug` | Página pública da barbearia (link próprio, sem login) |
| `/barbearia/:identifier` | Página pública por slug ou UUID (compatibilidade) |
| `/login` | Login para administrador e barbearia |
| `/barbearia/painel` | Painel da barbearia |
| `/painel` | Alias do painel da barbearia |
| `/admin` | Visão geral do administrador |
| `/admin/barbearias` | Gestão de barbearias |

A página pública `/b/:slug` reúne as seções Serviços, Produtos, Horários, Agendar e Contatos, com navegação por âncoras. O painel da barbearia concentra as abas Serviços, Produtos, Horários, Agendamentos, Cortes, Relatório Mensal e Link & Contatos.

Regras de autorização e negócio relevantes:

- Barbearias desativadas deixam de aparecer publicamente e perdem o acesso autenticado.
- Excluir uma barbearia remove os dados associados conforme as regras de cascata do banco.
- Usuários com perfil diferente não podem acessar rotas protegidas de outro perfil.
- Todas as rotas autenticadas da barbearia filtram os dados pelo `barbershop_id` do usuário, incluindo agendamentos, cortes, relatório, perfil e uploads.
- Preços e valores são armazenados como números inteiros em centavos.
- Horários de atendimento e agendamentos usam o fuso `America/Sao_Paulo` e intervalos de 30 minutos dentro da grade semanal configurada.
- Um índice único parcial no banco impede dois agendamentos ativos (status diferente de `CANCELADO`) no mesmo horário para a mesma barbearia. Em conflito, a API responde `409` com `code: "SLOT_TAKEN"`.

## API

A API utiliza autenticação Bearer JWT, com duração configurada de 8 horas.

```http
Authorization: Bearer <token>
```

Respostas de erro seguem o formato:

```json
{
  "error": "Mensagem de erro",
  "code": "CODIGO_OPCIONAL"
}
```

| Método | Rota | Acesso |
| --- | --- | --- |
| `GET` | `/api/health` | Público |
| `POST` | `/api/auth/login` | Público |
| `GET` | `/api/auth/me` | Autenticado |
| `GET` | `/api/public/barbershops` | Público |
| `GET` | `/api/public/barbershops/:id` | Público (slug ou UUID) |
| `GET` | `/api/public/b/:slug` | Público |
| `GET` | `/api/public/b/:slug/availability?date=YYYY-MM-DD` | Público |
| `POST` | `/api/public/b/:slug/appointments` | Público |
| `GET` | `/api/barbershop/appointments` | Barbearia |
| `PATCH` | `/api/barbershop/appointments/:id` | Barbearia |
| `GET/POST` | `/api/barbershop/services` | Barbearia |
| `PUT/DELETE` | `/api/barbershop/services/:id` | Barbearia |
| `GET/POST` | `/api/barbershop/products` | Barbearia |
| `PUT/DELETE` | `/api/barbershop/products/:id` | Barbearia |
| `GET/PUT` | `/api/barbershop/schedules` | Barbearia |
| `GET/POST` | `/api/barbershop/haircuts` | Barbearia |
| `PATCH/DELETE` | `/api/barbershop/haircuts/:id` | Barbearia |
| `GET` | `/api/barbershop/reports/monthly?month=YYYY-MM` | Barbearia |
| `GET/PATCH` | `/api/barbershop/profile` | Barbearia |
| `POST` | `/api/barbershop/uploads/logo` | Barbearia |
| `POST` | `/api/barbershop/uploads/product-image` | Barbearia |
| `GET` | `/api/admin/overview` | Administrador |
| `GET/POST` | `/api/admin/barbershops` | Administrador |
| `PUT/DELETE` | `/api/admin/barbershops/:id` | Administrador |

Exemplo de payload de serviço ou produto (produtos aceitam `imageUrl` opcional):

```json
{
  "name": "Corte masculino",
  "priceCents": 4500
}
```

Agendamento público:

```json
{
  "serviceId": "uuid-do-servico",
  "date": "2026-12-30",
  "time": "14:30",
  "clientName": "Nome do cliente",
  "clientPhone": "(11) 99999-9999"
}
```

`clientPhone` é opcional. A API valida se o serviço pertence à barbearia, se o dia está na grade semanal e se o horário está dentro dela. Conflitos de horário retornam `409` com `code: "SLOT_TAKEN"`.

- `GET /api/barbershop/appointments` retorna `{ appointments }`. `PATCH /api/barbershop/appointments/:id` aceita `{ "status": "CONCLUIDO" }` ou `{ "status": "CANCELADO" }`. Ao concluir, um corte é criado automaticamente (ou confirmado, se já houver um corte vinculado ao agendamento); não é possível reverter um agendamento concluído.
- Cortes usam `{ serviceId?, priceCents, performedAt, notes?, appointmentId? }`, onde `performedAt` é uma data/hora local no formato `YYYY-MM-DDTHH:MM`. `GET /api/barbershop/haircuts` retorna `{ haircuts }`.
- `GET /api/barbershop/reports/monthly?month=YYYY-MM` retorna `{ report: { month, totalHaircuts, totalRevenueCents } }`. O CSV é gerado no frontend a partir desse relatório.
- `PATCH /api/barbershop/profile` aceita `logo_url`, `phone_whatsapp`, `instagram` e `slug`, retornando `{ profile }`. O slug é normalizado para letras minúsculas, números e hífens; o Instagram aceita `@` ou URL completa e é salvo como handle.
- Uploads usam `multipart/form-data` no campo `file` (PNG, JPG, WEBP ou SVG, até 5 MB). `POST /api/barbershop/uploads/logo` salva a imagem no Storage e atualiza o perfil; `POST /api/barbershop/uploads/product-image` aceita `productId`/`product_id` opcional no corpo ou query string e, quando informado, vincula a imagem ao produto da mesma barbearia.

Os horários semanais usam `dayOfWeek` de `0` (domingo) a `6` (sábado):

```json
{
  "schedules": [
    {
      "dayOfWeek": 0,
      "enabled": false,
      "startTime": null,
      "endTime": null
    },
    {
      "dayOfWeek": 1,
      "enabled": true,
      "startTime": "09:00",
      "endTime": "19:00"
    }
  ]
}
```

## Variáveis de ambiente

### Arquivo único: `.env`

| Variável | Descrição |
| --- | --- |
| `PORT` | Porta da API; padrão `3333` |
| `WEB_ORIGIN` | Origens CORS permitidas, separadas por vírgula |
| `DATABASE_URL` | Connection string PostgreSQL/Supabase; obrigatório |
| `DATABASE_SSL` | `true` para PostgreSQL gerenciado; `false` para uso local |
| `JWT_SECRET` | Chave JWT com pelo menos 32 caracteres |
| `SUPABASE_URL` | URL do projeto Supabase, usada para enviar imagens ao Storage |
| `SUPABASE_SECRET_KEY` | Chave secreta do servidor (`sb_secret_...`), usada apenas no backend para uploads |
| `SUPABASE_SERVICE_ROLE_KEY` | Opcional; compatibilidade com a chave legada `service_role` (JWT). Tem prioridade menor que `SUPABASE_SECRET_KEY` |
| `SUPABASE_STORAGE_BUCKET` | Bucket público de imagens; padrão `barberhub` |
| `ADMIN_EMAIL` | Usada temporariamente por scripts administrativos |
| `ADMIN_PASSWORD` | Usada temporariamente por scripts administrativos |

Nunca faça commit de arquivos `.env` ou credenciais.

`VITE_API_URL` também pode ser definida nesse arquivo para apontar o frontend para uma API pública em produção; deixe vazia no desenvolvimento.

## Supabase

1. Crie um projeto no [Supabase](https://supabase.com).
2. Copie a connection string do projeto, preferencialmente do Session Pooler em ambientes sem IPv6.
3. Configure `DATABASE_URL` em `.env` e defina `DATABASE_SSL=true`.
4. Execute `sql/schema.sql` no SQL Editor ou use `npm run db:init` apontando para o banco do Supabase.
5. Execute `npm run create-admin` no ambiente que terá acesso ao banco de produção.

O schema cria as tabelas `barbershops`, `users`, `services`, `products`, `schedules`, `appointments` e `haircut_records`, com índices únicos parciais que impedem conflitos de horário e cortes duplicados por agendamento. O arquivo é idempotente e pode ser reaplicado em bancos já existentes.

### Supabase Storage (logo e fotos de produtos)

1. No painel do Supabase, acesse **Storage** e crie um bucket público chamado `barberhub` (ou o nome definido em `SUPABASE_STORAGE_BUCKET`).
2. Configure as variáveis `SUPABASE_URL`, `SUPABASE_SECRET_KEY` e `SUPABASE_STORAGE_BUCKET` no servidor (`.env` local e variáveis de ambiente da Vercel). `SUPABASE_SECRET_KEY` recebe a chave secreta `sb_secret_...` encontrada em **Project Settings > API Keys**.
3. As imagens são enviadas pelo backend por `multipart/form-data` (Multer em memória, sem gravação em disco) para pastas por barbearia (`barbershops/<id>/...`) e as URLs públicas são salvas em `barbershops.logo_url` e `products.image_url`.
4. O backend envia a chave secreta apenas no cabeçalho `apikey` da API REST do Storage. Chaves novas `sb_secret_...` não são JWT e não devem ir em `Authorization: Bearer`; a chave legada `service_role` (JWT) continua aceita como fallback.
5. Se o upload falhar, o backend registra nos logs da Vercel o status HTTP retornado pelo Supabase, `error.message`, bucket, caminho e origem da chave usada, sem expor o valor da chave.
6. A chave secreta nunca deve ser exposta no frontend nem versionada. Se o bucket aceitar apenas `image/png` e `image/jpeg`, limite os uploads a esses formatos ou habilite `image/webp` e `image/svg+xml` nas configurações do bucket.

O schema habilita RLS nas tabelas. A aplicação deve acessar o banco por uma conexão direta da API; não exponha chaves administrativas ou a connection string ao frontend.

## Deploy

### Vercel

O projeto está configurado para publicar frontend e API no mesmo domínio
`https://barberhub-psi.vercel.app/`.

1. Importe o repositório na Vercel.
2. Mantenha o diretório raiz do projeto e não defina outro framework preset.
3. Configure as variáveis de ambiente do projeto:
   - `NODE_ENV=production`
   - `DATABASE_URL` com a conexão PostgreSQL/Supabase de produção
   - `DATABASE_SSL=true`
   - `JWT_SECRET` com pelo menos 32 caracteres
   - `WEB_ORIGIN=https://barberhub-psi.vercel.app`
   - `SUPABASE_URL` com a URL do projeto Supabase
   - `SUPABASE_SECRET_KEY` com a chave secreta `sb_secret_...` do Supabase
   - `SUPABASE_STORAGE_BUCKET=barberhub` (ou o nome do bucket público criado)
4. Execute o schema e crie o administrador no banco de produção antes do primeiro acesso. Aplique novamente `sql/schema.sql` em bancos existentes para criar as novas tabelas e colunas da v3.1.

O `vercel.json` do projeto compila o frontend em `dist/client`, mantém `/api/*` na função
serverless `api/index.ts` e aplica fallback de SPA para as rotas do React Router.

### Outros provedores

#### API

Para provedores como Render, Railway, Fly.io ou VPS:

- Comando de build: `npm install && npm run build`
- Comando de inicialização: `npm run start:server`
- Configure `NODE_ENV=production`, `DATABASE_URL`, `DATABASE_SSL=true`, `JWT_SECRET`, `WEB_ORIGIN`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY` e `SUPABASE_STORAGE_BUCKET`.
- `WEB_ORIGIN` deve conter a URL pública do frontend. Várias origens podem ser separadas por vírgula.
- Execute `npm run db:init` e o script de criação do administrador no banco de produção antes do primeiro acesso.

#### Frontend

Para Vercel, Netlify ou provedores semelhantes:

- Diretório raiz: raiz do repositório
- Comando de build: `npm run build`
- Diretório de saída: `dist/client`
- Configure `VITE_API_URL` com a URL pública da API, sem barra no final.
- Para hospedar frontend e API separadamente, configure `VITE_API_URL` com a URL pública da API.
- Para o domínio da Vercel indicado acima, os arquivos devem ser publicados pelo mesmo projeto
  e `VITE_API_URL` pode permanecer vazia, pois o frontend usa `/api` no mesmo domínio.

O frontend e a API devem utilizar URLs HTTPS em produção, e a URL do frontend deve estar autorizada em `WEB_ORIGIN`.

## Segurança

- Não versionar credenciais, arquivos `.env` ou a chave JWT.
- Utilizar um `JWT_SECRET` aleatório e exclusivo por ambiente.
- Utilizar senha forte para administrador e banco de dados.
- Restringir `WEB_ORIGIN` às origens necessárias.
- Não expor credenciais de PostgreSQL, `SUPABASE_SECRET_KEY` ou chaves `service_role` no frontend.
- Criar backups e aplicar atualizações de dependências regularmente.

## Contribuição

Contribuições são bem-vindas. Para manter a qualidade do projeto:

1. Crie uma branch a partir da branch principal.
2. Faça alterações pequenas e focadas.
3. Execute `npm run typecheck` e `npm run lint`.
4. Execute `npm run build` quando a alteração afetar integração ou configuração.
5. Descreva o problema, a solução e o impacto em um pull request.

Não inclua dados reais, credenciais ou arquivos de ambiente em commits.

## Licença

Este projeto está licenciado sob a [MIT License](./LICENSE).
