/**
 * Testes de segurança ponta a ponta do BarberHub.
 *
 * Uso (precisa de um PostgreSQL onde o usuário possa criar/remover banco):
 *   TEST_DATABASE_ADMIN_URL="postgresql://usuario:senha@localhost:5432/postgres" npm run test:security
 *
 * O script cria um banco temporário, aplica sql/schema.sql, sobe a API em porta
 * efêmera com um Supabase Storage simulado local, executa os cenários de
 * 401/403, IDOR entre barbearias, mass assignment, uploads inválidos/grandes,
 * vazamento em rotas públicas, headers/CORS e rate limits. Ao final remove o banco.
 */
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { fileURLToPath } from 'node:url';
import type { AddressInfo } from 'node:net';

const TEST_SECRET = 'test-secret-barberhub-security-check-0123456789abcdef';
const TEST_PASSWORD = 'SenhaForte123!';
const TEST_NEW_PASSWORD = 'NovaSenhaForte456!';
const TEST_STORAGE_KEY = 'sb_secret_test_only_security_check_key';

interface ApiResult {
  status: number;
  headers: Headers;
  text: string;
  body: Record<string, unknown> | null;
}

let baseUrl = '';

async function api(
  path: string,
  options: {
    method?: string;
    token?: string;
    json?: unknown;
    formData?: FormData;
    headers?: Record<string, string>;
  } = {},
): Promise<ApiResult> {
  const headers = new Headers(options.headers);
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`);

  let body: RequestInit['body'] | undefined;
  if (options.formData) {
    body = options.formData;
  } else if (options.json !== undefined) {
    headers.set('Content-Type', 'application/json');
    body = JSON.stringify(options.json);
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body,
    redirect: 'manual',
  });
  const text = await response.text();
  let parsed: Record<string, unknown> | null = null;
  try {
    const value: unknown = JSON.parse(text);
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      parsed = value as Record<string, unknown>;
    }
  } catch {
    parsed = null;
  }

  return { status: response.status, headers: response.headers, text, body: parsed };
}

let passed = 0;
const failures: string[] = [];

async function check(name: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    passed += 1;
    console.log(`OK   ${name}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    failures.push(`${name}: ${message}`);
    console.log(`FAIL ${name} -> ${message}`);
  }
}

function createForm(
  bytes: Uint8Array,
  type: string,
  filename: string,
  fields?: Record<string, string>,
): FormData {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type }), filename);
  if (fields) {
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
  }
  return form;
}

function dateInSaoPaulo(daysFromNow: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(Date.now() + daysFromNow * 86_400_000));
}

async function main() {
  const adminUrl = process.env.TEST_DATABASE_ADMIN_URL;
  if (!adminUrl) {
    throw new Error(
      'Defina TEST_DATABASE_ADMIN_URL (ex.: postgresql://usuario:senha@localhost:5432/postgres).',
    );
  }

  const dbName = `barberhub_security_${Date.now()}_${Math.floor(Math.random() * 10_000)}`;
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`CREATE DATABASE "${dbName}"`);

  const tempUrl = new URL(adminUrl);
  tempUrl.pathname = `/${dbName}`;

  let appServer: Server | null = null;
  let storageServer: Server | null = null;
  let setupClient: pg.Client | null = null;
  let dbModule: { pool: pg.Pool } | null = null;

  try {
    setupClient = new pg.Client({ connectionString: tempUrl.toString() });
    await setupClient.connect();

    const schemaSql = await readFile(
      fileURLToPath(new URL('../../../sql/schema.sql', import.meta.url)),
      'utf8',
    );
    await setupClient.query(schemaSql);

    const storageUploads: Array<{
      path: string;
      apiKey: string | null;
      authorization: string | null;
      contentType: string | null;
      size: number;
    }> = [];

    storageServer = createServer((req, res) => {
      if (req.method === 'POST' && req.url?.startsWith('/storage/v1/object/')) {
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          storageUploads.push({
            path: req.url ?? '',
            apiKey: typeof req.headers.apikey === 'string' ? req.headers.apikey : null,
            authorization:
              typeof req.headers.authorization === 'string'
                ? req.headers.authorization
                : null,
            contentType:
              typeof req.headers['content-type'] === 'string'
                ? req.headers['content-type']
                : null,
            size: Buffer.concat(chunks).length,
          });
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ Key: req.headers['x-key'] ?? 'ok' }));
        });
        return;
      }
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'not found' }));
    });
    await new Promise<void>((resolve) => storageServer!.listen(0, '127.0.0.1', resolve));
    const storageAddress = storageServer.address() as AddressInfo;
    const storageUrl = `http://127.0.0.1:${storageAddress.port}`;

    // Configura o ambiente antes de importar env.ts/app.ts (dotenv não sobrescreve process.env).
    process.env.NODE_ENV = 'test';
    process.env.WEB_ORIGIN = 'http://localhost:5173,https://barberhub-psi.vercel.app';
    process.env.DATABASE_URL = tempUrl.toString();
    process.env.DATABASE_SSL = 'false';
    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED = 'true';
    process.env.JWT_SECRET = TEST_SECRET;
    process.env.SUPABASE_URL = storageUrl;
    process.env.SUPABASE_SECRET_KEY = TEST_STORAGE_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.SUPABASE_STORAGE_BUCKET = 'barberhub';

    // Seeds mínimos para os testes (senha com custo baixo só para acelerar o script).
    const passwordHash = await bcrypt.hash(TEST_PASSWORD, 4);
    const shopA = (
      await setupClient.query<{ id: string }>(
        `INSERT INTO barbershops (name, slug) VALUES ('Barbearia A', 'barbearia-a') RETURNING id`,
      )
    ).rows[0]!.id;
    const shopB = (
      await setupClient.query<{ id: string }>(
        `INSERT INTO barbershops (name, slug) VALUES ('Barbearia B', 'barbearia-b') RETURNING id`,
      )
    ).rows[0]!.id;

    await setupClient.query(
      `INSERT INTO users (email, password_hash, role, barbershop_id)
       VALUES
         ('admin@test.local', $1, 'ADMIN', NULL),
         ('a@test.local', $1, 'BARBERSHOP', $2),
         ('b@test.local', $1, 'BARBERSHOP', $3)`,
      [passwordHash, shopA, shopB],
    );

    for (const shopId of [shopA, shopB]) {
      await setupClient.query(
        `INSERT INTO schedules (barbershop_id, day_of_week, start_time, end_time, enabled)
         SELECT $1, day, '09:00'::time, '18:00'::time, TRUE
         FROM generate_series(0, 6) AS day`,
        [shopId],
      );
      await setupClient.query(
        `INSERT INTO services (barbershop_id, name, price_cents)
         VALUES ($1, 'Corte', 4500), ($1, 'Barba', 3000)`,
        [shopId],
      );
      await setupClient.query(
        `INSERT INTO products (barbershop_id, name, price_cents)
         VALUES ($1, 'Pomada', 3500)`,
        [shopId],
      );
    }

    const serviceA = (
      await setupClient.query<{ id: string }>(
        `SELECT id FROM services WHERE barbershop_id = $1 LIMIT 1`,
        [shopA],
      )
    ).rows[0]!.id;
    const serviceB = (
      await setupClient.query<{ id: string }>(
        `SELECT id FROM services WHERE barbershop_id = $1 LIMIT 1`,
        [shopB],
      )
    ).rows[0]!.id;
    const productB = (
      await setupClient.query<{ id: string }>(
        `SELECT id FROM products WHERE barbershop_id = $1 LIMIT 1`,
        [shopB],
      )
    ).rows[0]!.id;

    const futureDate = dateInSaoPaulo(10);
    const appointmentB = (
      await setupClient.query<{ id: string }>(
        `INSERT INTO appointments (barbershop_id, service_id, client_name, client_phone, scheduled_at)
         VALUES ($1, $2, 'Cliente Secreto B', '(11) 98888-7777',
                 ($3::date + '11:00'::time) AT TIME ZONE 'America/Sao_Paulo')
         RETURNING id`,
        [shopB, serviceB, futureDate],
      )
    ).rows[0]!.id;

    const haircutB = (
      await setupClient.query<{ id: string }>(
        `INSERT INTO haircut_records (barbershop_id, service_id, price_cents, performed_at)
         VALUES ($1, $2, 7777, NOW()) RETURNING id`,
        [shopB, serviceB],
      )
    ).rows[0]!.id;

    const { createApp } = await import('../app.js');
    dbModule = await import('../db.js');
    const app = createApp();
    appServer = await new Promise<Server>((resolve) => {
      let server: Server;
      server = app.listen(0, '127.0.0.1', () => resolve(server));
    });
    const address = appServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;

    // ---------------------------------------------------------------- headers
    await check('headers de segurança e health check', async () => {
      const result = await api('/api/health');
      assert.equal(result.status, 200);
      assert.equal(result.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(result.headers.get('x-frame-options'), 'DENY');
      assert.equal(
        result.headers.get('referrer-policy'),
        'strict-origin-when-cross-origin',
      );
      const csp = result.headers.get('content-security-policy') ?? '';
      assert.match(csp, /default-src 'none'/);
      assert.match(csp, /frame-ancestors 'none'/);
      assert.ok(result.headers.get('permissions-policy'));
      assert.equal(result.headers.get('x-powered-by'), null);
    });

    // ------------------------------------------------------------------- CORS
    await check('CORS rejeita origem desconhecida', async () => {
      const result = await api('/api/health', {
        headers: {
          Origin: 'https://evil.example',
          'Access-Control-Request-Method': 'GET',
        },
      });
      assert.equal(result.status, 403);
      assert.equal(result.headers.get('access-control-allow-origin'), null);
    });

    await check('CORS permite apenas domínio oficial configurado', async () => {
      const result = await api('/api/health', {
        headers: { Origin: 'https://barberhub-psi.vercel.app' },
      });
      assert.equal(result.status, 200);
      assert.equal(
        result.headers.get('access-control-allow-origin'),
        'https://barberhub-psi.vercel.app',
      );
    });

    // -------------------------------------------------------------- 401 básicos
    await check('rotas protegidas retornam 401 sem token', async () => {
      for (const path of [
        '/api/auth/me',
        '/api/barbershop/services',
        '/api/admin/overview',
        '/api/barbershop/uploads/logo',
      ]) {
        const result = await api(path);
        assert.equal(result.status, 401, `${path} deveria retornar 401`);
      }
    });

    await check('token inválido/expirado/assinatura errada retorna 401', async () => {
      const invalid = await api('/api/auth/me', { token: 'nao-e-um-jwt' });
      assert.equal(invalid.status, 401);

      const expired = jwt.sign(
        { role: 'ADMIN', tv: 0 },
        TEST_SECRET,
        {
          algorithm: 'HS256',
          subject: '00000000-0000-4000-8000-000000000000',
          issuer: 'barberhub-api',
          audience: 'barberhub-web',
          expiresIn: -10,
        },
      );
      assert.equal((await api('/api/auth/me', { token: expired })).status, 401);

      const wrongSecret = jwt.sign(
        { role: 'ADMIN', tv: 0 },
        `${TEST_SECRET}-outro`,
        {
          algorithm: 'HS256',
          subject: '00000000-0000-4000-8000-000000000000',
          issuer: 'barberhub-api',
          audience: 'barberhub-web',
          expiresIn: '1h',
        },
      );
      assert.equal((await api('/api/auth/me', { token: wrongSecret })).status, 401);
    });

    // --------------------------------------------------------------- logins OK
    async function login(email: string, password: string) {
      return api('/api/auth/login', {
        method: 'POST',
        json: { email, password },
      });
    }

    const loginA = await login('a@test.local', TEST_PASSWORD);
    const loginB = await login('b@test.local', TEST_PASSWORD);
    const loginAdmin = await login('admin@test.local', TEST_PASSWORD);

    await check('login emite JWT curto com claims esperados', async () => {
      assert.equal(loginA.status, 200, loginA.text);
      assert.equal(loginB.status, 200, loginB.text);
      assert.equal(loginAdmin.status, 200, loginAdmin.text);
      const token = String(loginA.body?.token ?? '');
      assert.ok(token.length > 20);
      const decoded = jwt.decode(token, { complete: true });
      assert.ok(decoded && typeof decoded === 'object');
      assert.equal((decoded as { header: { alg: string } }).header.alg, 'HS256');
      const payload = decoded.payload as jwt.JwtPayload;
      assert.equal(payload.role, 'BARBERSHOP');
      assert.equal(payload.iss, 'barberhub-api');
      assert.equal(payload.aud, 'barberhub-web');
      assert.ok(typeof payload.exp === 'number' && typeof payload.iat === 'number');
      assert.ok(payload.exp - payload.iat <= 3600, 'token deveria expirar em até 1h');
      assert.equal('password_hash' in (loginA.body ?? {}), false);
    });

    const tokenA = String(loginA.body?.token ?? '');
    const tokenB = String(loginB.body?.token ?? '');
    const tokenAdmin = String(loginAdmin.body?.token ?? '');
    assert.ok(tokenA && tokenB && tokenAdmin, 'tokens de login ausentes');

    // --------------------------------------------------------------------- RBAC
    await check('RBAC: barbearia não acessa admin (403) e admin não acessa painel (403)', async () => {
      const shopInAdmin = await api('/api/admin/overview', { token: tokenA });
      assert.equal(shopInAdmin.status, 403);

      const adminInShop = await api('/api/barbershop/services', { token: tokenAdmin });
      assert.equal(adminInShop.status, 403);

      const shopCreateAdmin = await api('/api/admin/barbershops', {
        method: 'POST',
        token: tokenA,
        json: { name: 'Hack', email: 'hack@test.local', password: 'SenhaForte123!' },
      });
      assert.equal(shopCreateAdmin.status, 403);
    });

    // ------------------------------------------------------------------- mass assignment / tenant override
    await check('campos extras e barbershop_id divergente são rejeitados (400)', async () => {
      const extraBody = await api('/api/barbershop/services', {
        method: 'POST',
        token: tokenA,
        json: { name: 'Invasão', priceCents: 100, role: 'ADMIN' },
      });
      assert.equal(extraBody.status, 400);
      assert.match(extraBody.text, /campos não permitidos/i);

      const snakeBody = await api('/api/barbershop/services', {
        method: 'POST',
        token: tokenA,
        json: { name: 'Invasão', priceCents: 100, barbershop_id: shopB },
      });
      assert.equal(snakeBody.status, 400);
      assert.match(snakeBody.text, /barbershop_id/i);

      const queryOverride = await api(
        `/api/barbershop/services?barbershopId=${shopB}`,
        {
          method: 'POST',
          token: tokenA,
          json: { name: 'Invasão', priceCents: 100 },
        },
      );
      assert.equal(queryOverride.status, 400);
      assert.match(queryOverride.text, /barbershop_id/i);

      const queryList = await api(`/api/barbershop/services?barbershop_id=${shopB}`, {
        token: tokenA,
      });
      assert.equal(queryList.status, 400);
      assert.match(queryList.text, /barbershop_id/i);

      const loginExtra = await api('/api/auth/login', {
        method: 'POST',
        json: { email: 'a@test.local', password: TEST_PASSWORD, role: 'ADMIN' },
      });
      assert.equal(loginExtra.status, 400);
    });

    // --------------------------------------------------------------------- IDOR
    await check('IDOR: barbearia A não lê nem altera dados da barbearia B', async () => {
      const servicesA = await api('/api/barbershop/services', { token: tokenA });
      assert.equal(servicesA.status, 200);
      const listA = JSON.stringify(servicesA.body);
      assert.ok(!listA.includes(serviceB), 'serviço da B apareceu na listagem da A');

      const updateServiceB = await api(`/api/barbershop/services/${serviceB}`, {
        method: 'PUT',
        token: tokenA,
        json: { name: 'Alterado', priceCents: 1 },
      });
      assert.equal(updateServiceB.status, 404);

      const deleteServiceB = await api(`/api/barbershop/services/${serviceB}`, {
        method: 'DELETE',
        token: tokenA,
      });
      assert.equal(deleteServiceB.status, 404);

      const updateProductB = await api(`/api/barbershop/products/${productB}`, {
        method: 'PUT',
        token: tokenA,
        json: { name: 'Alterado', priceCents: 1 },
      });
      assert.equal(updateProductB.status, 404);

      const deleteProductB = await api(`/api/barbershop/products/${productB}`, {
        method: 'DELETE',
        token: tokenA,
      });
      assert.equal(deleteProductB.status, 404);

      const appointmentsA = await api('/api/barbershop/appointments', { token: tokenA });
      assert.equal(appointmentsA.status, 200);
      assert.ok(!JSON.stringify(appointmentsA.body).includes(appointmentB));

      const patchAppointmentB = await api(`/api/barbershop/appointments/${appointmentB}`, {
        method: 'PATCH',
        token: tokenA,
        json: { status: 'CANCELADO' },
      });
      assert.equal(patchAppointmentB.status, 404);

      const haircutsA = await api('/api/barbershop/haircuts', { token: tokenA });
      assert.equal(haircutsA.status, 200);
      assert.ok(!JSON.stringify(haircutsA.body).includes(haircutB));

      const patchHaircutB = await api(`/api/barbershop/haircuts/${haircutB}`, {
        method: 'PATCH',
        token: tokenA,
        json: { priceCents: 1 },
      });
      assert.equal(patchHaircutB.status, 404);

      const deleteHaircutB = await api(`/api/barbershop/haircuts/${haircutB}`, {
        method: 'DELETE',
        token: tokenA,
      });
      assert.equal(deleteHaircutB.status, 404);

      const createHaircutWithBService = await api('/api/barbershop/haircuts', {
        method: 'POST',
        token: tokenA,
        json: {
          serviceId: serviceB,
          priceCents: 1000,
          performedAt: `${futureDate}T12:00`,
        },
      });
      assert.equal(createHaircutWithBService.status, 400);

      const reportA = await api(
        `/api/barbershop/reports/monthly?month=${dateInSaoPaulo(0).slice(0, 7)}`,
        { token: tokenA },
      );
      assert.equal(reportA.status, 200);
      const report = reportA.body?.report as {
        totalHaircuts: number;
        totalRevenueCents: number;
      };
      assert.equal(report.totalHaircuts, 0);
      assert.equal(report.totalRevenueCents, 0);

      const uploadForProductB = await api('/api/barbershop/uploads/product-image', {
        method: 'POST',
        token: tokenA,
        formData: createForm(
          new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
          'image/png',
          'a.png',
          { productId: productB },
        ),
      });
      assert.equal(uploadForProductB.status, 404);
    });

    await check('schedules e profile validam campos e isolamento', async () => {
      const schedulesPayload = {
        schedules: Array.from({ length: 7 }, (_, dayOfWeek) => ({
          dayOfWeek,
          enabled: true,
          startTime: '08:00',
          endTime: '17:00',
        })),
      };
      const override = await api('/api/barbershop/schedules', {
        method: 'PUT',
        token: tokenA,
        json: { ...schedulesPayload, barbershop_id: shopB },
      });
      assert.equal(override.status, 400);

      const invalidProfileExtra = await api('/api/barbershop/profile', {
        method: 'PATCH',
        token: tokenA,
        json: { instagram: '@barbearia_a', barbershopId: shopB },
      });
      assert.equal(invalidProfileExtra.status, 400);

      const insecureInstagram = await api('/api/barbershop/profile', {
        method: 'PATCH',
        token: tokenA,
        json: { instagram: 'http://instagram.com/barbearia_a' },
      });
      assert.equal(insecureInstagram.status, 400);

      const validProfile = await api('/api/barbershop/profile', {
        method: 'PATCH',
        token: tokenA,
        json: { instagram: 'https://instagram.com/barbearia_a', phone_whatsapp: '(11) 99999-9999' },
      });
      assert.equal(validProfile.status, 200, validProfile.text);
      const profile = validProfile.body?.profile as { instagram: string };
      assert.equal(profile.instagram, 'barbearia_a');

      const schedulesB = await api('/api/barbershop/schedules', { token: tokenB });
      assert.equal(schedulesB.status, 200);
      const schedules = schedulesB.body?.schedules as Array<{ startTime: string | null }>;
      assert.equal(schedules[0]?.startTime, '09:00');
    });

    // ----------------------------------------------------------- rotas públicas
    await check('rotas públicas não expõem e-mails, hashes, tokens ou clientes', async () => {
      const list = await api('/api/public/barbershops');
      assert.equal(list.status, 200, list.text);
      assert.ok(!list.text.includes('@test.local'));
      assert.ok(!list.text.includes('password'));
      assert.ok(!list.text.includes('token'));

      const detail = await api('/api/public/b/barbearia-b');
      assert.equal(detail.status, 200, detail.text);
      assert.ok(!detail.text.includes('@test.local'));
      assert.ok(!detail.text.includes('password'));
      assert.ok(!detail.text.includes('Cliente Secreto B'));
      assert.ok(!detail.text.includes('98888-7777'));
      assert.ok(!detail.text.includes(serviceA), 'serviço da A vazou na página pública da B');

      const availability = await api(
        `/api/public/b/barbearia-b/availability?date=${futureDate}`,
      );
      assert.equal(availability.status, 200, availability.text);
      assert.ok(!availability.text.includes('Cliente Secreto B'));
      assert.ok(!availability.text.includes('98888-7777'));
      const slots = availability.body?.slots as Array<{ time: string; available: boolean }>;
      const slot11 = slots.find((slot) => slot.time === '11:00');
      assert.equal(slot11?.available, false, 'horário já agendado deveria estar indisponível');
    });

    await check('agendamento público valida campos, serviço da unidade e não devolve telefone', async () => {
      const extra = await api('/api/public/b/barbearia-b/appointments', {
        method: 'POST',
        json: {
          serviceId: serviceB,
          date: futureDate,
          time: '10:00',
          clientName: 'Cliente Público',
          clientPhone: '(11) 97777-6666',
          barbershop_id: shopA,
        },
      });
      assert.equal(extra.status, 400);

      const crossService = await api('/api/public/b/barbearia-b/appointments', {
        method: 'POST',
        json: {
          serviceId: serviceA,
          date: futureDate,
          time: '10:00',
          clientName: 'Cliente Público',
        },
      });
      assert.equal(crossService.status, 404);

      const created = await api('/api/public/b/barbearia-b/appointments', {
        method: 'POST',
        json: {
          serviceId: serviceB,
          date: futureDate,
          time: '10:00',
          clientName: 'Cliente Público',
          clientPhone: '(11) 97777-6666',
        },
      });
      assert.equal(created.status, 201, created.text);
      const appointment = created.body?.appointment as Record<string, unknown>;
      assert.equal('clientPhone' in appointment, false);
      assert.equal('scheduledAt' in appointment, false);
      assert.equal(appointment.date, futureDate);
      assert.equal(appointment.time, '10:00');

      const duplicate = await api('/api/public/b/barbearia-b/appointments', {
        method: 'POST',
        json: {
          serviceId: serviceB,
          date: futureDate,
          time: '10:00',
          clientName: 'Outro Cliente',
        },
      });
      assert.equal(duplicate.status, 409);
      assert.equal(duplicate.body?.code, 'SLOT_TAKEN');
    });

    // ------------------------------------------------------------------ uploads
    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    await check('upload válido usa prefixo da barbearia, UUID e chave secreta no apikey', async () => {
      const result = await api('/api/barbershop/uploads/logo', {
        method: 'POST',
        token: tokenA,
        formData: createForm(pngHeader, 'image/png', 'logo.png'),
      });
      assert.equal(result.status, 201, result.text);
      const uploaded = storageUploads.at(-1);
      assert.ok(uploaded, 'upload não chegou ao Storage simulado');
      assert.equal(uploaded.apiKey, TEST_STORAGE_KEY);
      assert.equal(uploaded.authorization, null);
      assert.equal(uploaded.contentType, 'image/png');
      const objectPath = String(result.body?.path ?? '');
      assert.match(
        objectPath,
        new RegExp(`^barbershops/${shopA}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.png$`),
      );
      const url = String(result.body?.url ?? '');
      assert.ok(url.startsWith(`${storageUrl}/storage/v1/object/public/barberhub/`));
    });

    await check('upload rejeita SVG, tipo sem magic bytes, corpo vazio e arquivo >5MB', async () => {
      const svg = await api('/api/barbershop/uploads/logo', {
        method: 'POST',
        token: tokenA,
        formData: createForm(
          new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
          'image/svg+xml',
          'x.svg',
        ),
      });
      assert.equal(svg.status, 400);

      const spoof = await api('/api/barbershop/uploads/logo', {
        method: 'POST',
        token: tokenA,
        formData: createForm(new TextEncoder().encode('não é png'), 'image/png', 'fake.png'),
      });
      assert.equal(spoof.status, 400);

      const empty = await api('/api/barbershop/uploads/logo', {
        method: 'POST',
        token: tokenA,
        formData: createForm(new Uint8Array([]), 'image/png', 'vazio.png'),
      });
      assert.equal(empty.status, 400);

      const large = new Uint8Array(5 * 1024 * 1024 + 1);
      large.set(pngHeader, 0);
      const oversized = await api('/api/barbershop/uploads/logo', {
        method: 'POST',
        token: tokenA,
        formData: createForm(large, 'image/png', 'grande.png'),
      });
      assert.equal(oversized.status, 413, oversized.text);
    });

    await check('upload de produto rejeita productId divergente e campo extra', async () => {
      const divergent = await api(
        `/api/barbershop/uploads/product-image?productId=${productB}`,
        {
          method: 'POST',
          token: tokenA,
          formData: createForm(pngHeader, 'image/png', 'p.png', { productId: serviceA }),
        },
      );
      assert.equal(divergent.status, 400);

      const extra = await api('/api/barbershop/uploads/logo', {
        method: 'POST',
        token: tokenA,
        formData: createForm(pngHeader, 'image/png', 'p.png', { foo: 'bar' }),
      });
      assert.equal(extra.status, 400);
    });

    // ------------------------------------------------------------- rate limits
    await check('login não enumera contas e bloqueia força bruta com 429', async () => {
      const existingWrong = await login('a@test.local', 'SenhaErrada123!');
      const unknownWrong = await login('naoexiste@test.local', 'SenhaErrada123!');
      assert.equal(existingWrong.status, 401);
      assert.equal(unknownWrong.status, 401);
      assert.equal(existingWrong.body?.error, unknownWrong.body?.error);

      let blocked = false;
      for (let attempt = 0; attempt < 15; attempt += 1) {
        const failed = await login('a@test.local', 'SenhaErrada123!');
        if (failed.status === 429) {
          blocked = true;
          break;
        }
        assert.equal(failed.status, 401, `tentativa ${attempt + 1} deveria ser 401`);
      }
      assert.ok(blocked, 'rate limit de login não foi acionado');
      const blockedAgain = await login('a@test.local', TEST_PASSWORD);
      assert.equal(blockedAgain.status, 429, blockedAgain.text);
    });

    await check('agendamento público tem rate limit (429)', async () => {
      let sawTooMany = false;
      for (let attempt = 0; attempt < 15; attempt += 1) {
        const response = await api('/api/public/b/barbearia-b/appointments', {
          method: 'POST',
          json: {},
        });
        if (response.status === 429) {
          sawTooMany = true;
          break;
        }
        assert.equal(response.status, 400);
      }
      assert.ok(sawTooMany, 'rate limit do agendamento público não foi acionado');
    });

    await check('uploads têm rate limit (429)', async () => {
      let sawTooMany = false;
      for (let attempt = 0; attempt < 40; attempt += 1) {
        const response = await api('/api/barbershop/uploads/logo', {
          method: 'POST',
          token: tokenA,
        });
        if (response.status === 429) {
          sawTooMany = true;
          break;
        }
        assert.equal(response.status, 400);
      }
      assert.ok(sawTooMany, 'rate limit de uploads não foi acionado');
    });

    // ------------------------------------------------------- revogação de sessão
    await check('alteração de senha pelo admin revoga tokens antigos', async () => {
      const before = await api('/api/auth/me', { token: tokenA });
      assert.equal(before.status, 200);

      const updated = await api(`/api/admin/barbershops/${shopA}`, {
        method: 'PUT',
        token: tokenAdmin,
        json: { password: TEST_NEW_PASSWORD },
      });
      assert.equal(updated.status, 200, updated.text);

      const after = await api('/api/auth/me', { token: tokenA });
      assert.equal(after.status, 401);
    });
  } finally {
    if (appServer) {
      await new Promise<void>((resolve) => appServer!.close(() => resolve()));
      appServer.closeAllConnections?.();
    }
    if (storageServer) {
      await new Promise<void>((resolve) => storageServer!.close(() => resolve()));
      storageServer.closeAllConnections?.();
    }
    if (dbModule) {
      await dbModule.pool.end().catch(() => undefined);
    }
    if (setupClient) {
      await setupClient.end().catch(() => undefined);
    }
    await admin.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`).catch(async () => {
      await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`).catch(() => undefined);
    });
    await admin.end().catch(() => undefined);
  }

  console.log(`\n${passed} teste(s) aprovado(s), ${failures.length} falha(s).`);
  if (failures.length > 0) {
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error('Falha fatal nos testes de segurança:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
