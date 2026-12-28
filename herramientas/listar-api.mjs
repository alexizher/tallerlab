// Escribe docs/API.md con las rutas de los controladores: node herramientas/listar-api.mjs
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { decir, RAIZ } from './comun.mjs';

const VERBO = /@(Get|Post|Put|Patch|Delete)\((?:'([^']*)')?\)/;

function rutasDe(archivo) {
  const codigo = readFileSync(archivo, 'utf8');
  // La ruta base a veces es una constante del mismo archivo.
  const texto = codigo.replace(/@Controller\((\w+)\)/g, (original, nombre) => {
    const valor = new RegExp(`const ${nombre} = '([^']*)'`).exec(codigo)?.[1];
    return valor === undefined ? original : `@Controller('${valor}')`;
  });
  const partes = texto.split(/^(?=(?:@\w+\(.*\)\n)*@Controller\()/m);
  return partes.flatMap((clase) => {
    const base = /@Controller\((?:'([^']*)')?\)([\s\S]*?)export class/.exec(clase);
    if (!base) return [];
    const [encabezado, cuerpo] = clase.split(/export class[^\n]*\{/, 2);
    const acceso = (texto) => {
      // El panel se marca público para la sesión del taller, pero tiene su propio guard.
      if (texto.includes('PanelPlataformaGuard')) return 'Administración de la plataforma';
      if (texto.includes('@Publico()')) return 'Pública';
      const roles = /@Roles\(([^)]*)\)/.exec(texto)?.[1];
      return roles ? roles.replace(/['\s]/g, '').split(',').filter(Boolean).join(', ') : null;
    };
    // Cada método empieza después del cierre del anterior: ahí están todos sus decoradores.
    return (cuerpo ?? '').split(/\n {2}\}\n/).flatMap((metodo) => {
      const verbo = VERBO.exec(metodo);
      if (!verbo) return [];
      const ruta = `/${[base[1], verbo[2]].filter(Boolean).join('/')}`;
      return [
        {
          metodo: verbo[1].toUpperCase(),
          ruta,
          acceso: acceso(metodo) ?? acceso(encabezado) ?? 'Con sesión',
        },
      ];
    });
  });
}

const secciones = globSync('apps/api/src/**/*.controller.ts', { cwd: RAIZ })
  .sort()
  .map((archivo) => ({ archivo, rutas: rutasDe(path.join(RAIZ, archivo)) }))
  .filter(({ rutas }) => rutas.length > 0);
const total = secciones.reduce((suma, { rutas }) => suma + rutas.length, 0);

const lineas = [
  '# Rutas de la API',
  '',
  `${total} rutas. Desde la web llevan el prefijo \`/api\`; directo a la API (puerto 3000), no.`,
  'Las rutas de un taller necesitan la cabecera `X-Taller` con su subdominio. La web la pone sola.',
  '"Con sesión" acepta a cualquier usuario autenticado; el caso de uso puede restringir más.',
];
for (const { archivo, rutas } of secciones) {
  lineas.push(
    '',
    `## ${path.basename(archivo, '.controller.ts')}`,
    '',
    `[Código](../${archivo})`,
    '',
  );
  lineas.push('| Método | Ruta | Acceso |', '| --- | --- | --- |');
  for (const r of rutas) lineas.push(`| ${r.metodo} | \`${r.ruta}\` | ${r.acceso} |`);
}
writeFileSync(path.join(RAIZ, 'docs/API.md'), `${lineas.join('\n')}\n`);
decir(`${total} rutas en docs/API.md`);
