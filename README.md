# BarberHub

Plataforma para gerenciamento de barbearias, construída com uma API REST em Node.js/TypeScript e um frontend em React. O projeto oferece áreas públicas e administrativas separadas por perfil, com autenticação por JWT e persistência em PostgreSQL.

## Visão geral

BarberHub é organizado em três experiências:

- **Clientes:** consultam barbearias ativas, serviços, produtos e horários de atendimento.
- **Barbearias:** autenticam-se para gerenciar serviços, produtos e horários semanais.
- **Administradores:** gerenciam barbearias e acompanham indicadores gerais.

O banco inicia vazio. Não há seeds, dados fictícios ou usuários padrões. O primeiro administrador é criado por um script protegido por variáveis de ambiente.

## Principais funcionalidades

- Diretório público de barbearias ativas.
- Página pública por slug ou UUID.
- Login único com redirecionamento por perfil.
- Gestão de serviços e produtos por barbearia.
- Configuração semanal de horários.
- Cadastro, edição, ativação, desativação e exclusão de barbearias.
- Controle de acesso por perfil e validação de dados de entrada.
- RLS habilitado no schema PostgreSQL, com acesso pela API.

## Tecnologias

**Backend**

- Node.js e TypeScript
- Express 5
- PostgreSQL
- JWT e bcrypt
- Zod
- Helmet e CORS

**Frontend**

- React 19
- Vite
- React Router
- Tailwind CSS 4
- TypeScript

**Infraestrutura**

- npm Workspaces
- PostgreSQL local ou gerenciado (Supabase)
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
```

Gere uma chave para `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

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
| `/barbearia/:slug` | Página pública da barbearia |
| `/login` | Login para administrador e barbearia |
| `/painel` | Painel da barbearia |
| `/admin` | Visão geral do administrador |
| `/admin/barbearias` | Gestão de barbearias |

Regras de autorização relevantes:

- Barbearias desativadas deixam de aparecer publicamente e perdem o acesso autenticado.
- Excluir uma barbearia remove os dados associados conforme as regras de cascata do banco.
- Usuários com perfil diferente não podem acessar rotas protegidas de outro perfil.
- Preços são armazenados como números inteiros em centavos.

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
| `GET` | `/api/public/barbershops/:id` | Público |
| `GET/POST` | `/api/barbershop/services` | Barbearia |
| `PUT/DELETE` | `/api/barbershop/services/:id` | Barbearia |
| `GET/POST` | `/api/barbershop/products` | Barbearia |
| `PUT/DELETE` | `/api/barbershop/products/:id` | Barbearia |
| `GET/PUT` | `/api/barbershop/schedules` | Barbearia |
| `GET` | `/api/admin/overview` | Administrador |
| `GET/POST` | `/api/admin/barbershops` | Administrador |
| `PUT/DELETE` | `/api/admin/barbershops/:id` | Administrador |

Exemplo de payload de serviço ou produto:

```json
{
  "name": "Corte masculino",
  "priceCents": 4500
}
```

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

O schema habilita RLS nas tabelas. A aplicação deve acessar o banco por uma conexão direta da API; não exponha `service_role`, chaves administrativas ou a connection string ao frontend.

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
4. Execute o schema e crie o administrador no banco de produção antes do primeiro acesso.

O `vercel.json` do projeto compila o frontend em `dist/client`, mantém `/api/*` na função
serverless `api/index.ts` e aplica fallback de SPA para as rotas do React Router.

### Outros provedores

#### API

Para provedores como Render, Railway, Fly.io ou VPS:

- Comando de build: `npm install && npm run build`
- Comando de inicialização: `npm run start:server`
- Configure `NODE_ENV=production`, `DATABASE_URL`, `DATABASE_SSL=true`, `JWT_SECRET` e `WEB_ORIGIN`.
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
- Não expor credenciais de PostgreSQL ou `service_role` no frontend.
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
