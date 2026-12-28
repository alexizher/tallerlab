import { Injectable } from '@nestjs/common';
import {
  type AgregarModelo,
  type GuardarModelo,
  type ModeloEscrito,
  type ModeloPendiente,
  type ModelosPanel,
  tipoMotor,
} from '@tallerlab/contracts';
import { Prisma } from '../../../generated/prisma/client.js';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import { PREFIJO_PLATAFORMA } from '../domain/intervenciones.js';
import type { ModelosPlataforma, ResultadoModelo } from '../domain/modelos-plataforma.js';

const LIMITE_PENDIENTES = 100;
const ENTIDAD = 'modelo_moto';
const CAMPOS = {
  id: true,
  tipo: true,
  marca: true,
  modelo: true,
  motor: true,
  cilindraje: true,
} as const;

type FilaPendiente = Omit<ModeloPendiente, 'motor' | 'cilindraje'> & {
  /** Motor y cilindraje juntos, para no mezclar los de dos vehículos distintos. */
  readonly motorizacion: string;
};

function aPendiente({ motorizacion, ...fila }: FilaPendiente): ModeloPendiente {
  const [motor, cilindraje] = motorizacion.split('|');
  return {
    ...fila,
    motor: tipoMotor.safeParse(motor).data ?? null,
    cilindraje: cilindraje ? Number(cilindraje) : null,
  };
}

type Tx = Prisma.TransactionClient;

/** Cómo se comparan los nombres: sin mayúsculas ni espacios de más. */
const clave = (texto: Prisma.Sql): Prisma.Sql =>
  Prisma.sql`lower(btrim(regexp_replace(${texto}, '\\s+', ' ', 'g')))`;

@Injectable()
export class PrismaModelosPlataforma implements ModelosPlataforma {
  constructor(private readonly prisma: PrismaPlataforma) {}

  async panel(): Promise<ModelosPanel> {
    const [pendientes, catalogo] = await Promise.all([
      this.pendientes(),
      this.prisma.modeloMoto.findMany({
        select: CAMPOS,
        orderBy: [{ marca: 'asc' }, { modelo: 'asc' }],
      }),
    ]);
    return { pendientes, catalogo };
  }

  /** Solo cuentas y nombres de modelo: de los talleres y sus clientes no sale nada más. */
  private async pendientes(): Promise<ModeloPendiente[]> {
    const filas = await this.prisma.$queryRaw<FilaPendiente[]>`
      WITH escritos AS (
        SELECT
          (CASE WHEN placa ~ '^[A-Z]{3}[0-9]{3}$' THEN 'CARRO' ELSE 'MOTO' END)::"TipoVehiculo" AS tipo,
          ${clave(Prisma.sql`marca`)} AS clave_marca,
          ${clave(Prisma.sql`modelo`)} AS clave_modelo,
          btrim(marca) AS marca, btrim(modelo) AS modelo, taller_id,
          concat(motor::text, '|', cilindraje::text) AS motorizacion
        FROM moto
      )
      SELECT
        tipo::text AS tipo,
        mode() WITHIN GROUP (ORDER BY marca) AS marca,
        mode() WITHIN GROUP (ORDER BY modelo) AS modelo,
        mode() WITHIN GROUP (ORDER BY motorizacion) AS motorizacion,
        count(DISTINCT taller_id)::int AS talleres,
        count(*)::int AS vehiculos
      FROM escritos e
      WHERE clave_marca <> '' AND clave_modelo <> ''
        AND NOT EXISTS (
          SELECT 1 FROM modelo_moto c
          WHERE c.tipo = e.tipo
            AND ${clave(Prisma.sql`c.marca`)} = e.clave_marca
            AND ${clave(Prisma.sql`c.modelo`)} = e.clave_modelo
        )
        AND NOT EXISTS (
          SELECT 1 FROM modelo_revisado r
          WHERE r.tipo = e.tipo AND r.marca = e.clave_marca AND r.modelo = e.clave_modelo
        )
      GROUP BY tipo, clave_marca, clave_modelo
      ORDER BY talleres DESC, vehiculos DESC, clave_marca, clave_modelo
      LIMIT ${LIMITE_PENDIENTES}`;
    return filas.map(aPendiente);
  }

  agregar({ origen, ...modelo }: AgregarModelo, usuarioId: string): Promise<ResultadoModelo> {
    return this.cambiar(async (tx) => {
      const repetido = (await this.iguales(tx, modelo)).length > 0;
      if (repetido && !origen) return 'REPETIDO';
      if (origen) await this.marcarRevisado(tx, origen);
      const id = repetido ? null : (await tx.modeloMoto.create({ data: modelo })).id;
      await this.auditar(tx, usuarioId, id ? 'AGREGAR_MODELO' : 'UNIR_MODELO', id, {
        antes: origen,
        despues: modelo,
      });
      return 'OK';
    });
  }

  corregir(id: string, modelo: GuardarModelo, usuarioId: string): Promise<ResultadoModelo> {
    return this.cambiar(async (tx) => {
      const antes = await tx.modeloMoto.findUnique({ where: { id } });
      if (!antes) return 'NO_EXISTE';
      if ((await this.iguales(tx, modelo)).some((otro) => otro.id !== id)) return 'REPETIDO';
      await this.marcarRevisado(tx, antes);
      await tx.modeloMoto.update({ where: { id }, data: modelo });
      await this.auditar(tx, usuarioId, 'CORREGIR_MODELO', id, { antes, despues: modelo });
      return 'OK';
    });
  }

  quitar(id: string, usuarioId: string): Promise<ResultadoModelo> {
    return this.cambiar(async (tx) => {
      const antes = await tx.modeloMoto.findUnique({ where: { id } });
      if (!antes) return 'NO_EXISTE';
      await this.marcarRevisado(tx, antes);
      await tx.modeloMoto.delete({ where: { id } });
      await this.auditar(tx, usuarioId, 'QUITAR_MODELO', id, { antes });
      return 'OK';
    });
  }

  async descartar(escrito: ModeloEscrito, usuarioId: string): Promise<void> {
    await this.cambiar(async (tx) => {
      await this.marcarRevisado(tx, escrito);
      await this.auditar(tx, usuarioId, 'DESCARTAR_MODELO', null, { antes: escrito });
    });
  }

  /** De a un cambio por vez, para que dos personas no agreguen el mismo modelo. */
  private cambiar<T>(hacer: (tx: Tx) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`LOCK TABLE modelo_moto IN SHARE ROW EXCLUSIVE MODE`;
      return hacer(tx);
    });
  }

  private iguales(tx: Tx, { tipo, marca, modelo }: ModeloEscrito): Promise<{ id: string }[]> {
    return tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM modelo_moto
      WHERE tipo::text = ${tipo}
        AND ${clave(Prisma.sql`marca`)} = ${clave(Prisma.sql`${marca}`)}
        AND ${clave(Prisma.sql`modelo`)} = ${clave(Prisma.sql`${modelo}`)}`;
  }

  /** Evita que vuelva a pendientes mientras haya vehículos registrados con ese nombre. */
  private async marcarRevisado(tx: Tx, { tipo, marca, modelo }: ModeloEscrito): Promise<void> {
    await tx.$executeRaw`
      INSERT INTO modelo_revisado (tipo, marca, modelo)
      VALUES (
        ${tipo}::"TipoVehiculo",
        ${clave(Prisma.sql`${marca}`)},
        ${clave(Prisma.sql`${modelo}`)}
      )
      ON CONFLICT DO NOTHING`;
  }

  private async auditar(
    tx: Tx,
    usuarioId: string,
    accion: string,
    entidadId: string | null,
    datos: Prisma.InputJsonObject,
  ): Promise<void> {
    await tx.auditoria.create({
      data: {
        usuarioId,
        entidad: ENTIDAD,
        entidadId,
        accion: `${PREFIJO_PLATAFORMA}${accion}`,
        datos,
      },
    });
  }
}
