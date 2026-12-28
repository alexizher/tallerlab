// Llena el taller taller-demo con datos ficticios. Lo corre `make demo` dentro del contenedor
// de los emuladores, que ya tiene Node y alcanza a la web por la red de compose.
const API = 'http://taller-demo.web:3001/api';
const BANDEJA = 'http://127.0.0.1:4010/_mensajes';
const ADMIN = { email: 'admin@tallerlab.example', password: 'admin-local-1234' };
const CLAVE_PERSONAL = 'demo-local-1234';

const PERSONAL = [
  { nombre: 'Recepción Demo', email: 'recepcion@tallerlab.example', rol: 'RECEPCION' },
  { nombre: 'Mecánico Demo', email: 'mecanico@tallerlab.example', rol: 'MECANICO' },
];
const PAQUETES = [
  { nombre: 'Cambio de aceite', precioManoObra: 35_000, minutosEstimados: 30 },
  { nombre: 'Revisión general', precioManoObra: 90_000, minutosEstimados: 60 },
  { nombre: 'Mantenimiento de frenos', precioManoObra: 75_000, minutosEstimados: 60 },
];
// Existencias pensadas para probar límites: en cero, justas y por debajo del mínimo.
const REPUESTOS = [
  { sku: 'ACE-20W50', nombre: 'Aceite 20W50 x 1 L', precioVenta: 38_000, minimo: 8, cantidad: 24 },
  { sku: 'KIT-ARR', nombre: 'Kit de arrastre', precioVenta: 180_000, minimo: 1, cantidad: 1 },
  { sku: 'PAS-DEL', nombre: 'Pastillas de freno', precioVenta: 85_000, minimo: 4, cantidad: 2 },
  { sku: 'BUJ-CR7', nombre: 'Bujía CR7', precioVenta: 22_000, minimo: 5, cantidad: 0 },
];
const CLIENTES = [
  {
    cliente: { nombre: 'Marcela Ejemplo', telefono: '3000000011', email: 'marcela@correo.example' },
    moto: { placa: 'KLM42F', marca: 'Rodar', modelo: 'Centella NS 200', anio: 2021 },
    medidas: { cilindraje: 200, kmActual: 23_400 },
  },
  {
    cliente: { nombre: 'Jorge Ejemplo', telefono: '3000000012', email: 'jorge@correo.example' },
    moto: { placa: 'MTR58G', marca: 'MXT', modelo: 'QTR 125', anio: 2022 },
    medidas: { cilindraje: 125, kmActual: 11_800 },
  },
  {
    // Sin correo: sirve para probar qué pasa cuando no hay a dónde avisar.
    cliente: { nombre: 'Paola Ejemplo', telefono: '3000000013' },
    moto: { placa: 'JVN61C', marca: 'Kuntur', modelo: 'KMAX', anio: 2023 },
    medidas: { cilindraje: 155, kmActual: 9_700 },
  },
];

const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms));
let token;

async function pedir(metodo, ruta, cuerpo) {
  const res = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo && JSON.stringify(cuerpo),
  });
  const texto = await res.text();
  if (!res.ok) throw new Error(`${metodo} ${ruta}: ${res.status} ${texto}`);
  return texto ? JSON.parse(texto) : null;
}

async function esperarApi() {
  for (let intento = 0; intento < 60; intento++) {
    const res = await fetch(`${API}/health`).catch(() => null);
    if (res?.ok) return;
    await esperar(1000);
  }
  throw new Error('La API no respondió. Revisa make estado y make logs S=api.');
}

/** El personal define su contraseña con el enlace que llega a la bandeja de correo. */
async function definirClave(email) {
  for (let intento = 0; intento < 30; intento++) {
    const res = await fetch(`${BANDEJA}?canal=correo&para=${encodeURIComponent(email)}`);
    const enlace = /definir-clave#([\w-]+)/.exec(JSON.stringify(await res.json()))?.[1];
    if (enlace) return pedir('POST', '/auth/clave', { token: enlace, password: CLAVE_PERSONAL });
    await esperar(1000);
  }
  throw new Error(`No llegó el correo de ${email} a los emuladores.`);
}

await esperarApi();
({ accessToken: token } = await pedir('POST', '/auth/login', ADMIN));

if ((await pedir('GET', '/paquetes')).some(({ nombre }) => nombre === PAQUETES[0].nombre)) {
  console.log('taller-demo ya tenía datos: no se cambió nada.');
  process.exit(0);
}

await pedir('PATCH', '/configuracion', {
  llaveBreb: '@tallerdemo',
  banco: 'Banco de ejemplo',
  horario: Array.from({ length: 7 }, (_, dia) => ({ dia, abre: '06:00', cierra: '22:00' })),
});
for (const nombre of ['Bahía 1', 'Bahía 2']) await pedir('POST', '/bahias', { nombre });
for (const { minimo, cantidad, ...repuesto } of REPUESTOS) {
  const { id } = await pedir('POST', '/inventario/repuestos', { ...repuesto, stockMinimo: minimo });
  const costoUnitario = repuesto.precioVenta / 2;
  if (cantidad)
    await pedir('POST', `/inventario/repuestos/${id}/entradas`, { cantidad, costoUnitario });
}
for (const { cliente, moto, medidas } of CLIENTES) {
  const { id } = await pedir('POST', '/clientes', { ...cliente, aceptaTratamientoDatos: true });
  await pedir('POST', `/clientes/${id}/motos`, { ...moto, ...medidas });
}
for (const persona of PERSONAL) {
  await pedir('POST', '/usuarios/personal', persona);
  await definirClave(persona.email);
}
// Van de últimos: su presencia indica que la siembra terminó.
for (const paquete of PAQUETES.toReversed()) await pedir('POST', '/paquetes', paquete);

console.log(`Listo: http://taller-demo.localhost:3001/entrar
  Administración  ${ADMIN.email} / ${ADMIN.password}
  Recepción       ${PERSONAL[0].email} / ${CLAVE_PERSONAL}
  Mecánico        ${PERSONAL[1].email} / ${CLAVE_PERSONAL}
  Clientes        marcela@correo.example y jorge@correo.example (código en http://localhost:4010)`);
