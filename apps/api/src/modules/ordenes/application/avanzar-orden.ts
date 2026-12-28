import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import type { Orden } from '../domain/orden.js';
import { hayStockPara, type Propuesta } from '../domain/propuesta.js';
import type { PropuestaRepositorio } from '../domain/puertos.js';

/**
 * Cuando ya no queda ninguna propuesta pendiente (ni esperando pago), la orden sigue:
 * a reparar si hay stock de todo lo aprobado, o a esperar el repuesto.
 * `resuelta` es la propuesta que acaba de resolverse; si quedó aprobada cuenta como aprobada.
 */
export async function avanzarSiNoQuedanPendientes(
  propuestas: PropuestaRepositorio,
  orden: Orden,
  resuelta: Propuesta,
  actorId: UsuarioAutenticado['id'],
): Promise<void> {
  const quedanOtras = (await propuestas.pendientes(orden.id)).some(
    (p) => p.datos.id !== resuelta.datos.id,
  );
  if (quedanOtras || orden.estado !== 'ESPERANDO_APROBACION') return;
  const aprobadas = [
    ...(await propuestas.aprobadasDeLaRonda(orden.id)),
    ...(resuelta.datos.estado === 'APROBADA' ? [resuelta] : []),
  ];
  const ids = aprobadas.flatMap((p) => (p.datos.repuestoId ? [p.datos.repuestoId] : []));
  orden.resolverAprobacion(hayStockPara(aprobadas, await propuestas.stock(ids)), actorId);
}
