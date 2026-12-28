import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { ClienteDirectorio, DirectorioClientesRepositorio } from '../domain/puertos.js';

/** Escapa % y _ para que el texto se busque literal dentro de ILIKE. */
const literal = (texto: string) => texto.replace(/[\\%_]/g, (c) => `\\${c}`);

@Injectable()
export class PrismaDirectorioClientes implements DirectorioClientesRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  buscar(
    texto: string,
    huella: string | null,
    limite: number,
    archivados: boolean,
  ): Promise<ClienteDirectorio[]> {
    const patron = `%${literal(texto)}%`;
    const placa = `%${literal(texto.replace(/[\s-]/g, '').toUpperCase())}%`;
    const filtro = Prisma.sql`
      ${texto} = ''
         OR c.nombre ILIKE ${patron}
         OR EXISTS (SELECT 1 FROM moto m WHERE m.cliente_id = c.id AND m.placa LIKE ${placa})
         OR (${huella}::text IS NOT NULL AND c.telefono_busqueda = ${huella})`;
    const estado = archivados
      ? Prisma.sql`c.archivado_en IS NOT NULL`
      : Prisma.sql`c.archivado_en IS NULL`;
    return this.consultar(Prisma.sql`(${filtro}) AND ${estado}`, limite);
  }

  async porId(id: string): Promise<ClienteDirectorio | null> {
    const [fila] = await this.consultar(Prisma.sql`c.id = ${id}::uuid`, 1);
    return fila ?? null;
  }

  /** `filtro` se suma al del taller: nunca sale una ficha de otro taller. */
  private consultar(filtro: Prisma.Sql, limite: number): Promise<ClienteDirectorio[]> {
    const tallerId = ContextoTaller.actual();
    return this.prisma.$queryRaw<ClienteDirectorio[]>`
      SELECT c.id, c.nombre, u.email, c.archivado_en AS "archivadoEn",
             (u.superadmin OR EXISTS (SELECT 1 FROM membresia me WHERE me.usuario_id = c.usuario_id)) AS "esPersonal",
             c.telefono_cifrado AS "telefonoCifrado",
             c.documento_cifrado AS "documentoCifrado",
             COALESCE((SELECT array_agg(m.placa ORDER BY m.placa) FROM moto m WHERE m.cliente_id = c.id), '{}') AS placas,
             (SELECT MAX(o.creada_en) FROM orden o JOIN moto m ON m.id = o.moto_id WHERE m.cliente_id = c.id) AS "ultimaVisita",
             COALESCE((SELECT SUM(CASE WHEN p.tipo = 'DEVOLUCION' THEN -p.valor ELSE p.valor END) FROM pago p JOIN orden o ON o.id = p.orden_id
                       JOIN moto m ON m.id = o.moto_id WHERE m.cliente_id = c.id), 0)::float8 AS "totalGastado"
      FROM cliente c JOIN usuario u ON u.id = c.usuario_id
      WHERE c.taller_id = ${tallerId}::uuid AND (${filtro})
      ORDER BY "ultimaVisita" DESC NULLS LAST, c.nombre
      LIMIT ${limite}`;
  }
}
