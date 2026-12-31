import { Inject, Injectable } from '@nestjs/common';
import {
  type CambiarKitArrastre,
  type CatalogoPartes,
  type FichaResumen,
  type FichaTecnica,
  idFicha,
  type PiezaDeModelos,
  type PiezaPorCodigo,
  type PiezasDeFicha,
  type SistemaCatalogo,
  tipoDeVehiculo,
} from '@tallerlab/contracts';
import { Result } from '../../../shared/domain/index.js';
import { piezasDeFicha, piezasDeModelos, planDeFicha } from '../domain/piezas-de-ficha.js';
import { fichasParaMoto } from '../domain/fichas.js';
import { conKitDelTaller } from '../domain/kit-arrastre.js';
import { parecidoModelo } from '../domain/lector-catalogo.js';
import { FICHAS } from '../fichas/index.js';
import { CATALOGOS_REPOSITORIO, type CatalogosRepositorio } from '../domain/puertos.js';

/** Las fichas y los catálogos son de motos: un Nativa o un Lumbre de cuatro ruedas no los usa. */
const esCarro = (placa: string): boolean => tipoDeVehiculo(placa) === 'CARRO';

/** Sugiere piezas al cotizar: catálogos de la marca de la moto y sus piezas por sistema. */
@Injectable()
export class ConsultarCatalogos {
  constructor(@Inject(CATALOGOS_REPOSITORIO) private readonly repo: CatalogosRepositorio) {}

  /** Los de la marca de la moto, primero los que más se parecen a su modelo. */
  async paraMoto(motoId: string): Promise<Result<CatalogoPartes[], 'MOTO_NO_EXISTE'>> {
    const moto = await this.repo.moto(motoId);
    if (!moto) return Result.fail('MOTO_NO_EXISTE');
    if (esCarro(moto.placa)) return Result.ok([]);
    const catalogos = await this.repo.deMarca(moto.marca);
    return Result.ok(
      catalogos
        .map((c) => ({ ...c, parecido: parecidoModelo(moto.modelo, c.modelo) }))
        .sort((a, b) => b.parecido - a.parecido || a.modelo.localeCompare(b.modelo, 'es')),
    );
  }

  piezaPorCodigo(codigo: string): Promise<PiezaPorCodigo | null> {
    return this.repo.piezaPorCodigo(codigo);
  }

  /** La lista para buscar un modelo sin tener la moto en el taller. */
  fichas(): FichaResumen[] {
    return FICHAS.map((f) => ({
      id: idFicha(f),
      marca: f.marca,
      modelo: f.modelo,
      variantes: f.variantes,
      conPlan: planDeFicha(f).length > 0,
    }));
  }

  async ficha(id: string): Promise<FichaTecnica | null> {
    const ficha = FICHAS.find((f) => idFicha(f) === id);
    return ficha ? (await this.conKits([ficha]))[0]! : null;
  }

  /** El taller completa o corrige el kit de arrastre de un modelo. */
  async guardarKit(
    id: string,
    kit: CambiarKitArrastre,
    usuarioId: string,
  ): Promise<Result<FichaTecnica, 'NO_EXISTE'>> {
    if (!FICHAS.some((f) => idFicha(f) === id)) return Result.fail('NO_EXISTE');
    await this.repo.guardarKit(id, kit, usuarioId);
    return Result.ok((await this.ficha(id))!);
  }

  private async conKits(fichas: readonly FichaTecnica[]): Promise<FichaTecnica[]> {
    const delTaller = await this.repo.kitsDelTaller(fichas.map(idFicha));
    return fichas.map((f) => conKitDelTaller(f, delTaller.get(idFicha(f)) ?? null));
  }

  /** Las fichas del modelo de la moto, la más precisa primero. */
  async fichasDeMoto(motoId: string): Promise<Result<FichaTecnica[], 'MOTO_NO_EXISTE'>> {
    const moto = await this.repo.moto(motoId);
    if (!moto) return Result.fail('MOTO_NO_EXISTE');
    if (esCarro(moto.placa)) return Result.ok([]);
    return Result.ok(await this.conKits(fichasParaMoto(FICHAS, moto.marca, moto.modelo)));
  }

  /** Piezas y trabajos de la ficha más precisa, listos para cotizar. null si no hay ficha. */
  async piezasDeMoto(motoId: string): Promise<Result<PiezasDeFicha | null, 'MOTO_NO_EXISTE'>> {
    const fichas = await this.fichasDeMoto(motoId);
    if (!fichas.ok) return fichas;
    const [ficha] = fichas.value;
    return Result.ok(ficha ? piezasDeFicha(ficha) : null);
  }

  /** Piezas y plan de un modelo escogido de la lista, sin tener el vehículo. */
  async piezasDeModelo(id: string): Promise<PiezasDeFicha | null> {
    const ficha = await this.ficha(id);
    return ficha ? piezasDeFicha(ficha) : null;
  }

  /** Lo que usan los modelos que atiende el taller y todavía no está en su inventario. */
  async piezasDelTaller(): Promise<PiezaDeModelos[]> {
    const [modelos, nombres] = await Promise.all([
      this.repo.modelosDelTaller(),
      this.repo.nombresDeInventario(),
    ]);
    const fichas = modelos
      .filter((m) => !esCarro(m.placa))
      .flatMap((m) => fichasParaMoto(FICHAS, m.marca, m.modelo).slice(0, 1));
    const enInventario = new Set(nombres.map((n) => n.trim().toLowerCase()));
    return piezasDeModelos(await this.conKits([...new Set(fichas)])).filter(
      (p) => !enInventario.has(p.nombre.toLowerCase()),
    );
  }

  async porSistema(catalogoId: string): Promise<Result<SistemaCatalogo[], 'NO_EXISTE'>> {
    const piezas = await this.repo.piezas(catalogoId);
    if (!piezas) return Result.fail('NO_EXISTE');
    const sistemas = new Map<string, SistemaCatalogo['piezas']>();
    for (const { sistema, ...pieza } of piezas) {
      sistemas.set(sistema, [...(sistemas.get(sistema) ?? []), pieza]);
    }
    return Result.ok([...sistemas].map(([sistema, lista]) => ({ sistema, piezas: lista })));
  }
}
