-- Schema do sistema de barbearias.
-- Banco começa vazio: nenhum dado inicial, seed ou usuário padrão é criado aqui.
-- O primeiro administrador é criado manualmente com `npm run create-admin`.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS barbershops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT barbershops_name_length CHECK (char_length(btrim(name)) BETWEEN 2 AND 100),
  CONSTRAINT barbershops_slug_unique UNIQUE (slug),
  CONSTRAINT barbershops_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  barbershop_id UUID REFERENCES barbershops(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_email_unique UNIQUE (email),
  CONSTRAINT users_barbershop_unique UNIQUE (barbershop_id),
  CONSTRAINT users_role_check CHECK (role IN ('ADMIN', 'BARBERSHOP')),
  CONSTRAINT users_role_barbershop_check CHECK (
    (role = 'ADMIN' AND barbershop_id IS NULL)
    OR (role = 'BARBERSHOP' AND barbershop_id IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id UUID NOT NULL REFERENCES barbershops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT services_name_length CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  CONSTRAINT services_price_range CHECK (price_cents BETWEEN 0 AND 99999999)
);

CREATE INDEX IF NOT EXISTS services_barbershop_id_idx ON services (barbershop_id);

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id UUID NOT NULL REFERENCES barbershops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT products_name_length CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  CONSTRAINT products_price_range CHECK (price_cents BETWEEN 0 AND 99999999)
);

CREATE INDEX IF NOT EXISTS products_barbershop_id_idx ON products (barbershop_id);

CREATE TABLE IF NOT EXISTS schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id UUID NOT NULL REFERENCES barbershops(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL,
  start_time TIME,
  end_time TIME,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT schedules_barbershop_day_unique UNIQUE (barbershop_id, day_of_week),
  CONSTRAINT schedules_day_range CHECK (day_of_week BETWEEN 0 AND 6),
  CONSTRAINT schedules_enabled_times CHECK (
    NOT enabled OR (start_time IS NOT NULL AND end_time IS NOT NULL)
  ),
  CONSTRAINT schedules_time_order CHECK (
    start_time IS NULL OR end_time IS NULL OR end_time > start_time
  )
);

-- A API acessa o banco com a conexão direta (role owner/service).
-- RLS sem políticas bloqueia acesso anônimo via PostgREST do Supabase.
ALTER TABLE barbershops ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedules ENABLE ROW LEVEL SECURITY;
