import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import pg from 'pg';

/** Valores del entorno de desarrollo (infra/compose.dev.yml), nunca de producción. */
const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://tallerlab:tallerlab@localhost:55433/tallerlab';
const OTP_PEPPER = process.env.OTP_PEPPER ?? 'desarrollo-local-pimienta-otp-32-caracteres';
export const ADMIN = { email: 'admin@tallerlab.example', password: 'admin-local-1234' };
export const URL_BASE = process.env.E2E_URL ?? 'http://taller-demo.localhost:3001';
export const API = `${URL_BASE}/api`;

/** Dirección del front de otro taller: cambia solo el subdominio de E2E_URL. */
export function urlDeTaller(slug: string): string {
  const url = new URL(URL_BASE);
  url.hostname = url.hostname.replace(/^[^.]+/, slug);
  return url.origin;
}

/** Sufijo para que cada corrida use correos y placas propios. */
export function sufijo(): string {
  return randomInt(10_000, 99_999).toString();
}

/** Placa válida y única por corrida: tres letras, dos números y una letra. */
export function placaUnica(): string {
  const letra = () => String.fromCharCode(65 + randomInt(0, 26));
  return `${letra()}${letra()}${letra()}${randomInt(10, 99)}${letra()}`;
}

/**
 * Deja un código de acceso vigente para el cliente, firmado igual que la API.
 * Evita leerlo de la bandeja de los emuladores en cada prueba.
 */
export async function codigoDeAcceso(email: string): Promise<string> {
  const codigo = randomInt(0, 1_000_000).toString().padStart(6, '0');
  const cliente = new pg.Client({ connectionString: DATABASE_URL });
  await cliente.connect();
  try {
    const { rows } = await cliente.query<{ id: string }>(
      'SELECT id FROM usuario WHERE email = $1',
      [email],
    );
    const usuarioId = rows[0]?.id;
    if (!usuarioId) throw new Error(`No existe el usuario ${email}`);
    const hash = createHmac('sha256', OTP_PEPPER).update(`${usuarioId}:${codigo}`).digest('hex');
    await cliente.query(
      'UPDATE codigo_otp SET usado_en = now() WHERE usuario_id = $1 AND usado_en IS NULL',
      [usuarioId],
    );
    await cliente.query(
      `INSERT INTO codigo_otp (id, usuario_id, hash, expira_en) VALUES (gen_random_uuid(), $1, $2, now() + interval '10 minutes')`,
      [usuarioId, hash],
    );
    return codigo;
  } finally {
    await cliente.end();
  }
}

let tokenEnCache: Promise<string> | undefined;

/**
 * Un solo inicio de sesión del admin por corrida: la API limita a 5 por minuto
 * y las pruebas no deben gastarse ese cupo.
 */
export function tokenAdmin(): Promise<string> {
  tokenEnCache ??= pedirToken();
  return tokenEnCache;
}

async function pedirToken(): Promise<string> {
  return loginAdmin(API);
}

/** El superadmin entra a cualquier taller: `api` es `<url del taller>/api`. */
export async function loginAdmin(api: string): Promise<string> {
  const res = await fetch(`${api}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ADMIN),
  });
  if (!res.ok) throw new Error(`Login de admin falló: ${res.status}`);
  return ((await res.json()) as { accessToken: string }).accessToken;
}

export async function llamar(
  token: string,
  metodo: string,
  ruta: string,
  cuerpo?: unknown,
): Promise<unknown> {
  return llamarEn(API, token, metodo, ruta, cuerpo);
}

/** Igual que `llamar`, contra la API de otro taller (`<url del taller>/api`). */
export async function llamarEn(
  api: string,
  token: string,
  metodo: string,
  ruta: string,
  cuerpo?: unknown,
): Promise<unknown> {
  const res = await fetch(`${api}${ruta}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
  });
  if (!res.ok && res.status !== 409) throw new Error(`${metodo} ${ruta}: ${res.status}`);
  // Hay altas que responden 201 sin cuerpo.
  const texto = await res.text();
  return texto ? JSON.parse(texto) : null;
}

/**
 * Taller listo para reservar: abre todo el día todos los días (las pruebas
 * pueden correr a cualquier hora), una bahía y un paquete propio de la corrida.
 */
export async function prepararTaller(): Promise<{ paquete: string; paqueteId: string }> {
  const token = await tokenAdmin();
  const horario = Array.from({ length: 7 }, (_, dia) => ({ dia, abre: '00:00', cierra: '23:59' }));
  await llamar(token, 'PATCH', '/configuracion', { horario });
  await llamar(token, 'POST', '/bahias', { nombre: 'Bahía e2e' });
  const paquete = `Revisión e2e ${sufijo()}`;
  const creado = (await llamar(token, 'POST', '/paquetes', {
    nombre: paquete,
    precioManoObra: 50000,
    minutosEstimados: 30,
  })) as { id: string };
  return { paquete, paqueteId: creado.id };
}

/**
 * Inicio del cupo de media hora en curso, en hora de Colombia (UTC-5). Entre las
 * 11:30 y las 11:59 p. m. el cupo terminaría después del cierre (23:59): se usa el
 * anterior, que el personal sí puede agendar aunque ya haya empezado.
 */
export function cupoActual(): string {
  const mediaHora = 30 * 60 * 1000;
  const inicio = Math.floor(Date.now() / mediaHora) * mediaHora;
  const minutoColombia = (inicio / 60_000 - 5 * 60) % (24 * 60);
  const ultimoCupo = 23 * 60 + 30;
  return new Date(minutoColombia === ultimoCupo ? inicio - mediaHora : inicio).toISOString();
}

/** Slug del segundo taller de las pruebas; el compose le da el alias de red `segundo.web`. */
export const SEGUNDO_TALLER = 'segundo';
export const NOMBRE_SEGUNDO_TALLER = 'Taller Segundo';

/**
 * Crea por SQL, con el rol dueño, un segundo taller con su nombre en la configuración.
 * Es idempotente: las corridas siguientes lo reutilizan.
 */
export async function crearSegundoTaller(): Promise<void> {
  await registrarTallerDePrueba(SEGUNDO_TALLER, NOMBRE_SEGUNDO_TALLER);
}

export async function registrarTallerDePrueba(slug: string, nombre: string): Promise<void> {
  const cliente = new pg.Client({ connectionString: DATABASE_URL });
  await cliente.connect();
  try {
    const { rows } = await cliente.query<{ id: string }>(
      `INSERT INTO taller (id, slug, nombre, plan, estado, exento_cobro)
       VALUES (gen_random_uuid(), $1, $2, 'PRO', 'ACTIVO', true)
       ON CONFLICT (slug) DO UPDATE SET nombre = EXCLUDED.nombre, exento_cobro = true
       RETURNING id`,
      [slug, nombre],
    );
    await cliente.query(
      `INSERT INTO configuracion_taller (id, taller_id, nombre, actualizada_en)
       VALUES (gen_random_uuid(), $1, $2, now())
       ON CONFLICT (taller_id) DO UPDATE SET nombre = EXCLUDED.nombre`,
      [rows[0]!.id, nombre],
    );
  } finally {
    await cliente.end();
  }
}

/** Un carro con una marca y un modelo que no están en la lista de sugeridos. */
export async function registrarVehiculoDePrueba(slug: string, modelo: string): Promise<void> {
  const n = sufijo();
  await consultar(
    `WITH dueno AS (
       INSERT INTO usuario (id, email) VALUES (gen_random_uuid(), $3) RETURNING id
     ), cliente_nuevo AS (
       INSERT INTO cliente (id, taller_id, usuario_id, nombre, acepta_tratamiento_datos_en)
       SELECT gen_random_uuid(), t.id, dueno.id, 'Cliente e2e', now()
       FROM taller t, dueno WHERE t.slug = $1
       RETURNING id, taller_id
     )
     INSERT INTO moto (id, taller_id, cliente_id, placa, marca, modelo, cilindraje, km_actual, km_actual_en)
     SELECT gen_random_uuid(), taller_id, id, $4, 'Marca e2e', $2, 1598, 1000, now()
     FROM cliente_nuevo`,
    [
      slug,
      modelo,
      `modelo.${n}.${Date.now()}@correo.example`,
      `${placaUnica().slice(0, 3)}${n.slice(0, 3)}`,
    ],
  );
}

export const OPERADOR = 'operador@plataforma.example';

/** Cuenta de superadministración con la misma contraseña que ADMIN, solo para la prueba. */
export async function crearOperadorPlataforma(): Promise<void> {
  await consultar(
    `INSERT INTO usuario (id, email, nombre, hash_password, superadmin)
     SELECT gen_random_uuid(), $1, 'Operador', hash_password, true FROM usuario WHERE email = $2
     ON CONFLICT (email) DO UPDATE
       SET hash_password = EXCLUDED.hash_password, superadmin = true, activo = true`,
    [OPERADOR, ADMIN.email],
  );
}

/** Deja el plan Básico como lo siembra la migración: otras pruebas leen sus precios. */
export async function restaurarPlanBasico(): Promise<void> {
  await consultar(
    `UPDATE catalogo_plan SET nombre = 'Básico', precio_mensual_cop = 69000, whatsapp_mes = 0
     WHERE plan = 'BASICO'`,
    [],
  );
}

export async function consultar(sql: string, valores: readonly string[]): Promise<void> {
  const cliente = new pg.Client({ connectionString: DATABASE_URL });
  await cliente.connect();
  try {
    await cliente.query(sql, [...valores]);
  } finally {
    await cliente.end();
  }
}

/** Dirección del front sin subdominio: la de las páginas de la plataforma. */
export function urlRaiz(): string {
  const url = new URL(URL_BASE);
  url.hostname = url.hostname.replace(/^[^.]+\./, '');
  return url.origin;
}

/** Slug del taller que crea el e2e del registro; el compose le da el alias `registrado.web`. */
export const TALLER_REGISTRADO = 'registrado';
export const EMAIL_REGISTRADO = 'dueno@registrado.example';

/** Borra el taller del registro y sus restos para que la prueba pueda repetirse. */
export async function limpiarTallerRegistrado(): Promise<void> {
  const cliente = new pg.Client({ connectionString: DATABASE_URL });
  await cliente.connect();
  try {
    const slug = [TALLER_REGISTRADO];
    await cliente.query(
      'DELETE FROM membresia WHERE taller_id IN (SELECT id FROM taller WHERE slug = $1)',
      slug,
    );
    await cliente.query(
      'DELETE FROM bahia WHERE taller_id IN (SELECT id FROM taller WHERE slug = $1)',
      slug,
    );
    await cliente.query(
      'DELETE FROM paquete_servicio WHERE taller_id IN (SELECT id FROM taller WHERE slug = $1)',
      slug,
    );
    await cliente.query(
      'DELETE FROM configuracion_taller WHERE taller_id IN (SELECT id FROM taller WHERE slug = $1)',
      slug,
    );
    await cliente.query('DELETE FROM taller WHERE slug = $1', slug);
    await cliente.query('DELETE FROM registro_pendiente WHERE email = $1', [EMAIL_REGISTRADO]);
    await cliente.query(
      'DELETE FROM refresh_token WHERE usuario_id IN (SELECT id FROM usuario WHERE email = $1)',
      [EMAIL_REGISTRADO],
    );
    await cliente.query('DELETE FROM usuario WHERE email = $1', [EMAIL_REGISTRADO]);
  } finally {
    await cliente.end();
  }
}

/**
 * Deja un código conocido en el registro pendiente, firmado igual que la API.
 * Evita leerlo de la bandeja de los emuladores en cada prueba.
 */
export async function codigoDeRegistro(email: string): Promise<string> {
  const codigo = randomInt(0, 1_000_000).toString().padStart(6, '0');
  const cliente = new pg.Client({ connectionString: DATABASE_URL });
  await cliente.connect();
  try {
    const { rows } = await cliente.query<{ id: string }>(
      'SELECT id FROM registro_pendiente WHERE email = $1 ORDER BY creado_en DESC LIMIT 1',
      [email],
    );
    const id = rows[0]?.id;
    if (!id) throw new Error(`No hay registro pendiente de ${email}`);
    const hash = createHmac('sha256', OTP_PEPPER).update(`${id}:${codigo}`).digest('hex');
    await cliente.query('UPDATE registro_pendiente SET hash_codigo = $1 WHERE id = $2', [hash, id]);
    return codigo;
  } finally {
    await cliente.end();
  }
}

/** Enlace conocido de QA, sin acceder al buzón ni a secretos de producción. */
export async function enlaceDeAcceso(email: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const db = new pg.Client({ connectionString: DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query<{ usuario_id: string; taller_id: string }>(
      'SELECT c.usuario_id, c.taller_id FROM cliente c JOIN usuario u ON u.id = c.usuario_id JOIN taller t ON t.id = c.taller_id WHERE u.email = $1 AND t.slug = $2',
      [email, new URL(URL_BASE).hostname.split('.')[0]],
    );
    const cliente = rows[0];
    if (!cliente) throw new Error('Falta el cliente de QA');
    const hash = createHash('sha256').update(`${cliente.taller_id}:${token}`).digest('hex');
    await db.query(
      'UPDATE codigo_otp SET enlace_hash = $1 WHERE usuario_id = $2 AND usado_en IS NULL',
      [hash, cliente.usuario_id],
    );
    return `${URL_BASE}/acceso#${token}`;
  } finally {
    await db.end();
  }
}

/**
 * Enlace de confirmación conocido para una reserva sin cuenta pendiente. En desarrollo el
 * correo no sale y la API solo guarda el hash del token: se deja uno propio, como en `enlaceDeAcceso`.
 */
export async function enlaceDeConfirmacion(email: string): Promise<string> {
  const token = randomBytes(24).toString('base64url');
  const db = new pg.Client({ connectionString: DATABASE_URL });
  await db.connect();
  try {
    const hash = createHash('sha256').update(token).digest('hex');
    const { rowCount } = await db.query(
      `UPDATE solicitud_invitado SET hash_token = $1
       WHERE id = (SELECT id FROM solicitud_invitado WHERE email = $2 AND usada_en IS NULL ORDER BY creada_en DESC LIMIT 1)`,
      [hash, email],
    );
    if (!rowCount) throw new Error(`No hay solicitud pendiente de ${email}`);
    return `${URL_BASE}/reservar/confirmar#${token}`;
  } finally {
    await db.end();
  }
}

export const PASSWORD_REGISTRADO = 'clave-del-dueno-123';

/** Registra "Taller Registrado" por el formulario público, confirmando el correo con el código. */
export async function registrarTallerPorFormulario(page: Page): Promise<void> {
  await limpiarTallerRegistrado();
  await page.goto(`${urlRaiz()}/registro`);
  await page.getByLabel('Nombre del taller').fill('Taller Registrado');
  await expect(page.getByLabel('Dirección de tu taller')).toHaveValue('taller-registrado');
  await page.getByLabel('Dirección de tu taller').fill(TALLER_REGISTRADO);
  await page.getByRole('radio', { name: 'Motos y carros' }).check();
  await page.getByLabel('Tu nombre').fill('Dueño Registrado');
  await page.getByLabel('WhatsApp del taller').fill('300 123 4567');
  await page.getByLabel('Tu correo').fill(EMAIL_REGISTRADO);
  await page.getByLabel('Contraseña').fill(PASSWORD_REGISTRADO);
  await page.getByRole('button', { name: 'Enviarme el código' }).click();
  await expect(page.getByText('Enviamos un código')).toBeVisible();
  await page.getByLabel('Código').fill(await codigoDeRegistro(EMAIL_REGISTRADO));
  await page.getByRole('button', { name: 'Crear mi taller' }).click();
}

/** Slug del taller que vence su prueba en el e2e; el compose le da el alias `vencido.web`. */
export const TALLER_VENCIDO = 'vencido';

/**
 * Deja el taller `slug` en prueba (7 días por delante, sin pagos ni tarjeta) para poder
 * prepararlo con la API. Es idempotente: las corridas siguientes lo reutilizan.
 */
export async function crearTallerEnPrueba(slug: string, nombre: string): Promise<void> {
  const cliente = new pg.Client({ connectionString: DATABASE_URL });
  await cliente.connect();
  try {
    const { rows } = await cliente.query<{ id: string }>(
      `INSERT INTO taller (id, slug, nombre, plan, estado, prueba_hasta, exento_cobro)
       VALUES (gen_random_uuid(), $1, $2, 'TALLER', 'PRUEBA', now() + interval '7 days', false)
       ON CONFLICT (slug) DO UPDATE SET nombre = EXCLUDED.nombre, plan = 'TALLER', estado = 'PRUEBA',
         prueba_hasta = now() + interval '7 days', exento_cobro = false
       RETURNING id`,
      [slug, nombre],
    );
    const tallerId = rows[0]!.id;
    // Las reservas de una corrida anterior ocuparían el cupo en curso.
    await cliente.query('DELETE FROM reserva WHERE taller_id = $1', [tallerId]);
    await cliente.query('DELETE FROM periodo_pagado WHERE taller_id = $1', [tallerId]);
    await cliente.query('DELETE FROM cobro WHERE taller_id = $1', [tallerId]);
    await cliente.query('DELETE FROM perfil_cobro WHERE taller_id = $1', [tallerId]);
    await cliente.query(
      `INSERT INTO configuracion_taller (id, taller_id, nombre, actualizada_en)
       VALUES (gen_random_uuid(), $1, $2, now())
       ON CONFLICT (taller_id) DO UPDATE SET nombre = EXCLUDED.nombre`,
      [tallerId, nombre],
    );
  } finally {
    await cliente.end();
  }
}

/** Vence la prueba del taller: terminó ayer y no hay periodo pagado. */
export async function vencerPrueba(slug: string): Promise<void> {
  const cliente = new pg.Client({ connectionString: DATABASE_URL });
  await cliente.connect();
  try {
    await cliente.query(
      `UPDATE taller SET prueba_hasta = now() - interval '1 day' WHERE slug = $1`,
      [slug],
    );
  } finally {
    await cliente.end();
  }
}

/** Lo que la base guarda del taller: estado, periodos pagados y órdenes. */
export async function datosDeTaller(
  slug: string,
): Promise<{ estado: string; periodosPagados: number; ordenes: number }> {
  const cliente = new pg.Client({ connectionString: DATABASE_URL });
  await cliente.connect();
  try {
    const { rows } = await cliente.query<{
      estado: string;
      periodos: string;
      ordenes: string;
    }>(
      `SELECT t.estado,
              (SELECT count(*) FROM periodo_pagado p WHERE p.taller_id = t.id) AS periodos,
              (SELECT count(*) FROM orden o WHERE o.taller_id = t.id) AS ordenes
       FROM taller t WHERE t.slug = $1`,
      [slug],
    );
    const fila = rows[0];
    if (!fila) throw new Error(`No existe el taller ${slug}`);
    return {
      estado: fila.estado,
      periodosPagados: Number(fila.periodos),
      ordenes: Number(fila.ordenes),
    };
  } finally {
    await cliente.end();
  }
}

/** Deja `cantidad` cobros rechazados, cada uno avisado por correo y por Telegram. */
export async function crearHistorialDePrueba(slug: string, cantidad: number): Promise<void> {
  const cliente = new pg.Client({ connectionString: DATABASE_URL });
  await cliente.connect();
  try {
    await cliente.query(
      'DELETE FROM cobro WHERE taller_id = (SELECT id FROM taller WHERE slug = $1)',
      [slug],
    );
    await cliente.query(
      `WITH nuevo AS (
         INSERT INTO cobro (id, taller_id, periodo_inicio, periodo_fin, plan, valor_cop, intento,
           estado, bill, creado_en)
         SELECT gen_random_uuid(), t.id, now(), now() + interval '30 days', 'TALLER', 5000, n,
           'RECHAZADO', t.slug || '-' || n, now() - n * interval '1 day'
         FROM taller t, generate_series(1, $2::int) n WHERE t.slug = $1
         RETURNING id, creado_en
       )
       INSERT INTO aviso_cobro (cobro_id, tipo, canal, enviado_en)
       SELECT id, 'FALLO', canal, creado_en FROM nuevo, unnest(ARRAY['TALLER', 'TELEGRAM']) canal`,
      [slug, cantidad],
    );
  } finally {
    await cliente.end();
  }
}
