'use client';

import {
  type FichaTecnica,
  fichaTecnica,
  idFicha,
  type KitArrastre,
  type RepuestoInventario,
  repuestoInventario,
} from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Campo } from '@/components/configuracion/campo';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';
import { textoFuente } from './agrupar';
import { Valor } from './dato-grande';
import { DibujoHolgura } from './dibujo-holgura';
import { DibujoKit } from './dibujo-kit';
import { cadenasReforzadas, cambiosDeRelacion, textoKit } from './kit';
import { holguraDeCadena } from './puntos-de-apriete';
import { origenesDeFicha } from './vista';

const pesos = (n: number) => `$${n.toLocaleString('es-CO')}`;

function numeroONulo(datos: FormData, campo: string): number | null {
  const valor = String(datos.get(campo) ?? '').trim();
  return valor ? Number(valor) : null;
}

/** Repuestos del inventario que parecen del kit: por el paso de la cadena. */
function useEnInventario(paso: string | null): readonly RepuestoInventario[] {
  const { api } = useSesion();
  const [lista, setLista] = useState<readonly RepuestoInventario[]>([]);
  useEffect(() => {
    if (!paso) return;
    api(`/inventario/repuestos?q=${encodeURIComponent(paso)}`, z.array(repuestoInventario)).then(
      (encontrados) => setLista(encontrados.slice(0, 6)),
      () => setLista([]),
    );
  }, [api, paso]);
  return lista;
}

function textoRelacion(velocidadPct: number): string {
  const pct = `${Math.abs(velocidadPct).toLocaleString('es-CO')} %`;
  return velocidadPct > 0
    ? `${pct} más velocidad, ${pct} menos fuerza`
    : `${pct} más fuerza, ${pct} menos velocidad`;
}

function OriginalDeFabrica({
  kit,
  resumen,
  yaDibujado,
}: {
  readonly kit: KitArrastre;
  readonly resumen: string;
  /** El dibujo de la holgura ya muestra los dientes. */
  readonly yaDibujado: boolean;
}) {
  const { pinon, corona } = kit;
  const conDibujo = pinon !== null && corona !== null;
  const datos = [
    ['Cadena', kit.paso],
    ['Eslabones', kit.eslabones],
    ...(conDibujo
      ? []
      : ([
          ['Piñón', pinon],
          ['Corona', corona],
        ] as const)),
  ] as const;
  return (
    <>
      <dl className="grid grid-cols-2 gap-3">
        {datos.map(
          ([nombre, valor]) =>
            valor !== null && (
              <div key={nombre}>
                <dt className="text-sm text-muted-foreground">{nombre}</dt>
                <dd>
                  <Valor valor={String(valor)} />
                </dd>
              </div>
            ),
        )}
      </dl>
      {conDibujo && !yaDibujado && (
        <DibujoKit pinon={pinon} corona={corona} descripcion={resumen} />
      )}
    </>
  );
}

/**
 * Qué kit lleva la moto y con qué se puede cambiar: el original, la cadena reforzada del mismo
 * paso y relaciones para más velocidad o más fuerza. El mecánico completa lo que falte.
 */
export function KitDeArrastre({ ficha }: { readonly ficha: FichaTecnica }) {
  const { api, estado } = useSesion();
  const puedeCorregir =
    estado.tipo === 'activa' && ['ADMIN', 'MECANICO'].includes(estado.sesion.usuario.rol);
  const [kit, setKit] = useState<KitArrastre | undefined>(ficha.kitArrastre);
  const [editando, setEditando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const enInventario = useEnInventario(kit?.paso ?? null);

  async function guardar(datos: FormData) {
    try {
      const nueva = await api(`/catalogos/fichas/${idFicha(ficha)}/kit`, fichaTecnica, {
        metodo: 'PUT',
        cuerpo: {
          paso: String(datos.get('paso') ?? '').trim() || null,
          eslabones: numeroONulo(datos, 'eslabones'),
          pinon: numeroONulo(datos, 'pinon'),
          corona: numeroONulo(datos, 'corona'),
        },
      });
      setKit(nueva.kitArrastre);
      setEditando(false);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el kit');
    }
  }

  const holgura = holguraDeCadena(ficha);
  const resumen = kit ? textoKit(kit) : '';
  const reforzadas = cadenasReforzadas(kit?.paso ?? null);
  const relaciones = kit ? cambiosDeRelacion(kit) : [];

  return (
    <section aria-label="Kit de arrastre" className="overflow-hidden rounded-xl bg-card">
      {holgura && (
        <DibujoHolgura
          holgura={holgura}
          kit={kit}
          unicoManual={origenesDeFicha(ficha).length === 1}
          descripcion={[resumen, `${holgura.nombre}: ${holgura.valor}`].filter(Boolean).join(' · ')}
        />
      )}
      <div className="flex flex-col gap-3 p-4">
        <h3 className="font-heading text-lg font-semibold">Kit de arrastre</h3>

        <div>
          {kit && resumen ? (
            <OriginalDeFabrica kit={kit} resumen={resumen} yaDibujado={holgura !== undefined} />
          ) : (
            <p className="text-lg font-medium">Sin datos de fábrica todavía</p>
          )}
          {kit?.corregidoPorTaller && (
            <span className="block text-xs text-muted-foreground">Corregido por el taller</span>
          )}
          {kit?.fuente && !kit.corregidoPorTaller && (
            <span className="block text-xs text-muted-foreground">{textoFuente(kit.fuente)}</span>
          )}
          {kit?.nota && <span className="block text-xs text-muted-foreground">{kit.nota}</span>}
        </div>

        {reforzadas.length > 0 && (
          <div>
            <h4 className="font-semibold">Cadena reforzada, mismo paso</h4>
            <ul className="list-disc pl-5">
              {reforzadas.map((cadena) => (
                <li key={cadena}>
                  {cadena}
                  {kit?.eslabones ? `, ${kit.eslabones} eslabones` : ''}
                </li>
              ))}
              {kit?.referenciasReforzada.map((ref) => (
                <li key={ref.referencia}>
                  Referencia {ref.referencia}
                  <span className="block text-xs text-muted-foreground">
                    {textoFuente(ref.fuente)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {relaciones.length > 0 && (
          <div>
            <h4 className="font-semibold">Otra relación</h4>
            <ul className="divide-y">
              {relaciones.map((rel) => (
                <li
                  key={rel.titulo}
                  className="grid grid-cols-[4rem_1fr] items-baseline gap-3 py-2"
                >
                  <span className="font-heading text-2xl font-medium">
                    {rel.pinon}/{rel.corona}
                  </span>
                  <span>
                    <span className="font-medium">{rel.titulo}</span>
                    <span className="block">{textoRelacion(rel.velocidadPct)}</span>
                    <span className="block text-sm text-muted-foreground">{rel.aviso}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {enInventario.length > 0 && (
          <div>
            <h4 className="font-semibold">En el inventario</h4>
            <ul>
              {enInventario.map((rep) => (
                <li key={rep.id}>
                  {rep.nombre} · {rep.stock} en bodega · {pesos(rep.precioVenta)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {puedeCorregir && !editando && (
          <Button variant="outline" className="self-start" onClick={() => setEditando(true)}>
            {resumen ? 'Corregir el kit' : 'Completar el kit'}
          </Button>
        )}
        {editando && (
          <form action={guardar} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Campo etiqueta="Paso" name="paso" defaultValue={kit?.paso ?? ''} placeholder="428H" />
            <Campo
              etiqueta="Eslabones"
              name="eslabones"
              type="number"
              min={60}
              max={200}
              defaultValue={kit?.eslabones ?? ''}
            />
            <Campo
              etiqueta="Piñón"
              name="pinon"
              type="number"
              min={9}
              max={25}
              defaultValue={kit?.pinon ?? ''}
            />
            <Campo
              etiqueta="Corona"
              name="corona"
              type="number"
              min={25}
              max={70}
              defaultValue={kit?.corona ?? ''}
            />
            <div className="col-span-full flex gap-2">
              <Button type="submit">Guardar kit</Button>
              <Button type="button" variant="outline" onClick={() => setEditando(false)}>
                Cancelar
              </Button>
            </div>
          </form>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
