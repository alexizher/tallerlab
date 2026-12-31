import { execFileSync } from 'node:child_process';
import diagnostics from 'node:diagnostics_channel';

/**
 * Cuando una prueba lleva más de 3 segundos anota en qué paso iban las peticiones y cómo estaban
 * las conexiones. Busca la causa de las pruebas que se pegan de vez en cuando (issue #158).
 */
const AVISAR_A_LOS_MS = 3_000;
const ULTIMOS_PASOS = 30;

const pasos: string[] = [];
let inicio = 0;
let timer: NodeJS.Timeout | undefined;

const anotar = (paso: string) => {
  pasos.push(`${Math.round(performance.now() - inicio)} ms ${paso}`);
  if (pasos.length > ULTIMOS_PASOS) pasos.shift();
};
interface Mensaje {
  request?: { method?: string; path?: string; url?: string };
}
for (const canal of [
  'http.client.request.start',
  'http.client.response.finish',
  'http.client.request.error',
  'http.server.request.start',
  'http.server.response.finish',
])
  diagnostics.subscribe(canal, (mensaje) => {
    const { request } = mensaje as Mensaje;
    anotar(`${canal} ${request?.method ?? ''} ${request?.url ?? request?.path ?? ''}`);
  });

function conexiones(): string {
  try {
    const todas = execFileSync('ss', ['-tanpo'], { encoding: 'utf8', timeout: 2_000 });
    return todas
      .split('\n')
      .filter((linea) => linea.includes(`pid=${process.pid},`))
      .join('\n');
  } catch {
    return 'sin datos de ss';
  }
}

beforeEach(({ task }) => {
  pasos.length = 0;
  inicio = performance.now();
  timer = setTimeout(() => {
    process.stderr.write(
      `VIGIA "${task.name}" lleva 3 s\n${pasos.join('\n')}\nrecursos: ${process.getActiveResourcesInfo().join(' ')}\n${conexiones()}\n`,
    );
  }, AVISAR_A_LOS_MS);
});
afterEach(() => clearTimeout(timer));
