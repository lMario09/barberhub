-- Schema do BarberHub.
-- Banco começa vazio: nenhum dado inicial, seed ou usuário padrão é criado aqui.
-- O primeiro administrador é criado manualmente com `npm run create-admin`.
-- O arquivo é idempotente: pode ser executado novamente com segurança.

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

-- Perfil público da barbearia (logo, contatos e link próprio).
ALTER TABLE barbershops ADD COLUMN IF NOT EXISTS logo_url TEXT;
ALTER TABLE barbershops ADD COLUMN IF NOT EXISTS phone_whatsapp TEXT;
ALTER TABLE barbershops ADD COLUMN IF NOT EXISTS instagram TEXT;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  barbershop_id UUID REFERENCES barbershops(id) ON DELETE CASCADE,
  token_version INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_email_unique UNIQUE (email),
  CONSTRAINT users_barbershop_unique UNIQUE (barbershop_id),
  CONSTRAINT users_role_check CHECK (role IN ('ADMIN', 'BARBERSHOP')),
  CONSTRAINT users_role_barbershop_check CHECK (
    (role = 'ADMIN' AND barbershop_id IS NULL)
    OR (role = 'BARBERSHOP' AND barbershop_id IS NOT NULL)
  )
);

-- Revogação de sessões JWT: incrementada quando e-mail/senha são alterados.
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;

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
ALTER TABLE products ADD COLUMN IF NOT EXISTS image_url TEXT;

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

-- Agendamentos feitos pelos clientes na página pública.
-- O índice único parcial impede dois agendamentos ativos no mesmo horário da mesma barbearia.
CREATE TABLE IF NOT EXISTS appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id UUID NOT NULL REFERENCES barbershops(id) ON DELETE CASCADE,
  service_id UUID REFERENCES services(id) ON DELETE SET NULL,
  client_name TEXT NOT NULL,
  client_phone TEXT,
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDENTE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT appointments_status_check CHECK (status IN ('PENDENTE', 'CONCLUIDO', 'CANCELADO')),
  CONSTRAINT appointments_client_name_length CHECK (char_length(btrim(client_name)) BETWEEN 2 AND 100),
  CONSTRAINT appointments_client_phone_length CHECK (
    client_phone IS NULL OR char_length(btrim(client_phone)) BETWEEN 8 AND 30
  )
);

CREATE INDEX IF NOT EXISTS appointments_barbershop_id_idx ON appointments (barbershop_id, scheduled_at);
CREATE UNIQUE INDEX IF NOT EXISTS appointments_active_slot_unique
  ON appointments (barbershop_id, scheduled_at)
  WHERE status <> 'CANCELADO';

-- Cortes realizados (registro manual ou gerado ao concluir um agendamento).
CREATE TABLE IF NOT EXISTS haircut_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  barbershop_id UUID NOT NULL REFERENCES barbershops(id) ON DELETE CASCADE,
  appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
  service_id UUID REFERENCES services(id) ON DELETE SET NULL,
  price_cents INTEGER NOT NULL,
  performed_at TIMESTAMPTZ NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT haircut_records_price_range CHECK (price_cents BETWEEN 0 AND 99999999),
  CONSTRAINT haircut_records_notes_length CHECK (notes IS NULL OR char_length(notes) <= 500)
);

CREATE INDEX IF NOT EXISTS haircut_records_barbershop_performed_idx
  ON haircut_records (barbershop_id, performed_at);
CREATE UNIQUE INDEX IF NOT EXISTS haircut_records_appointment_unique
  ON haircut_records (appointment_id)
  WHERE appointment_id IS NOT NULL;

-- A API acessa o banco com a conexão direta (role owner/service).
-- RLS sem políticas bloqueia acesso anônimo via PostgREST do Supabase.
ALTER TABLE barbershops ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE services ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE haircut_records ENABLE ROW LEVEL SECURITY;

-- Em projetos Supabase, remove privilégios diretos das roles públicas/autenticadas.
-- (As policies de RLS continuam sem permissões, e a API usa a conexão direta do servidor.)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE barbershops, users, services, products, schedules, appointments, haircut_records FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE barbershops, users, services, products, schedules, appointments, haircut_records FROM authenticated;
  END IF;
END $$;
