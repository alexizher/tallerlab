/**
 * Importa los catálogos de partes en PDF a la base.
 *
 *   DATABASE_URL=... node dist/modules/catalogos/infrastructure/importar-catalogos.cli.js <carpeta>
 *
 * Busca los PDF con "partes" en el nombre dentro de <carpeta>/<MARCA>/..., los lee con
 * `pdftotext -layout` (paquete poppler) y reemplaza las piezas de cada archivo. Los que no
 * se pueden leer (escaneos o formatos que el lector no conoce) se cuentan al final.
 */
import { execFile } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../../generated/prisma/client.js';
import { datosDelArchivo, leerCatalogo, normalizarCodigo } from '../domain/lector-catalogo.js';

const ejecutar = promisify(execFile);
/** Menos de esto casi siempre es un PDF escaneado o un formato que el lector no entiende. */
const MINIMO_PIEZAS = 50;
/** Con todas las piezas en uno o dos sistemas, el lector no entendió las láminas. */
const MINIMO_SISTEMAS = 5;

async function pdfsDePartes(carpeta: string): Promise<string[]> {
  const entradas = await readdir(carpeta, { recursive: true, withFileTypes: true });
  return entradas
    .filter((e) => e.isFile() && /\.pdf$/i.test(e.name) && /partes/i.test(e.name))
    .map((e) => join(e.parentPath, e.name));
}

/** Devuelve cuántas piezas guardó; 0 si el archivo no sirvió. */
async function importar(prisma: PrismaClient, ruta: string): Promise<number> {
  const { stdout } = await ejecutar('pdftotext', ['-layout', ruta, '-'], {
    maxBuffer: 64 * 1024 * 1024,
  });
  const piezas = leerCatalogo(stdout);
  const archivo = basename(ruta);
  const sistemas = new Set(piezas.map((p) => p.sistema)).size;
  if (piezas.length < MINIMO_PIEZAS || sistemas < MINIMO_SISTEMAS) {
    // Si una importación anterior lo guardó mal, se quita.
    await prisma.catalogoPartes.deleteMany({ where: { archivo } });
    return 0;
  }
  const { marca, modelo } = datosDelArchivo(basename(dirname(ruta)), archivo);
  await prisma.$transaction(async (tx) => {
    await tx.catalogoPartes.deleteMany({ where: { archivo } });
    await tx.catalogoPartes.create({
      data: {
        marca,
        modelo,
        archivo,
        piezas: {
          createMany: {
            data: piezas.map((p, orden) => ({
              ...p,
              orden,
              codigoNormal: normalizarCodigo(p.codigo),
            })),
          },
        },
      },
    });
  });
  return piezas.length;
}

async function main(): Promise<void> {
  const carpeta = process.argv[2];
  const url = process.env['DATABASE_URL'];
  if (!carpeta || !url) {
    process.stderr.write('Uso: DATABASE_URL=... node importar-catalogos.cli.js <carpeta>\n');
    process.exit(1);
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  const omitidos: string[] = [];
  let importados = 0;
  try {
    for (const ruta of await pdfsDePartes(carpeta)) {
      const total = await importar(prisma, ruta);
      if (total === 0) omitidos.push(basename(ruta));
      else importados += 1;
      process.stdout.write(`${total > 0 ? 'ok' : '--'} ${total} ${basename(ruta)}\n`);
    }
  } finally {
    await prisma.$disconnect();
  }
  process.stdout.write(`\nImportados: ${importados}. No se pudieron leer: ${omitidos.length}.\n`);
}

void main();
