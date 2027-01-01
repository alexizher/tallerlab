'use client';

import {
  type CambiarCondicionesPrueba,
  cambiarCondicionesPrueba,
  type CambiarPlanCatalogo,
  type CatalogoPanel,
  catalogoPanel,
  type PlanPublico,
  type PlanTaller,
  planTaller,
} from '@tallerlab/contracts';
import { type FormEvent, type ReactNode, useCallback, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ErrorApi, peticion } from '@/lib/api';
import { formatoPesos } from '@/lib/formato';
import { CamposLimites } from './campos-limites';
import { useNombresPlan } from './catalogo-contexto';
import { CLASE_SELECT, RUTA, textoError } from './comun';
import { leerPlan } from './formularios';
import { Historial } from './historial';
import { Paginacion, usePaginas } from '@/components/paginacion';
import { Pestanas } from './pestanas';

const CAMBIOS_POR_PAGINA = 10;

type Guardar = (ruta: string, cuerpo: unknown) => Promise<void>;

/** Precios, límites y prueba que ve la web pública y usan los cobros nuevos. */
export function CatalogoPlataforma({
  catalogo,
  token,
  salir,
  alCambiar,
}: {
  readonly catalogo: CatalogoPanel;
  readonly token: string;
  readonly salir: () => void;
  readonly alCambiar: (catalogo: CatalogoPanel) => void;
}) {
  const [parte, setParte] = useState<PlanTaller | 'PRUEBA' | 'CAMBIOS'>('BASICO');
  const guardar: Guardar = async (ruta, cuerpo) => {
    try {
      alCambiar(
        await peticion(`${RUTA}/catalogo${ruta}`, catalogoPanel, { token, metodo: 'PUT', cuerpo }),
      );
    } catch (fallo) {
      if (fallo instanceof ErrorApi && fallo.status === 401) salir();
      throw fallo;
    }
  };
  return (
    <div className="space-y-5">
      <h2 className="font-heading text-2xl font-semibold">Planes y prueba</h2>
      <Pestanas
        nombre="Partes del catálogo"
        opciones={[
          ...catalogo.planes.map(({ plan, nombre }) => [plan, nombre] as const),
          ['PRUEBA', 'Prueba gratis'],
          ['CAMBIOS', 'Cambios'],
        ]}
        actual={parte}
        alElegir={setParte}
      />
      {/* Ocultos y no desmontados: cambiar de pestaña no borra lo que se esté escribiendo. */}
      {catalogo.planes.map((plan) => (
        <div key={plan.plan} hidden={parte !== plan.plan} className="max-w-3xl">
          <EditorPlan plan={plan} guardar={guardar} />
        </div>
      ))}
      <div hidden={parte !== 'PRUEBA'} className="max-w-3xl">
        <EditorPrueba prueba={catalogo.prueba} guardar={guardar} />
      </div>
      {parte === 'CAMBIOS' && <CambiosCatalogo cambios={catalogo.cambios} />}
    </div>
  );
}

function CambiosCatalogo({ cambios }: { readonly cambios: CatalogoPanel['cambios'] }) {
  const { visibles, paginacion } = usePaginas(cambios, CAMBIOS_POR_PAGINA);
  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <h3 className="font-heading text-xl font-semibold">Cambios del catálogo</h3>
      {cambios.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin cambios registrados.</p>
      ) : (
        <Historial intervenciones={visibles} />
      )}
      <Paginacion nombre="Páginas de cambios" {...paginacion} />
    </section>
  );
}

/** Formulario que muestra el efecto y pide confirmar antes de guardar. */
function FormularioConfirmado<T>({
  titulo,
  leer,
  efecto,
  guardar,
  children,
}: {
  readonly titulo: string;
  readonly leer: (datos: FormData) => T | null;
  readonly efecto: (cambio: T) => string;
  readonly guardar: (cambio: T) => Promise<void>;
  readonly children: ReactNode;
}) {
  const [porConfirmar, setPorConfirmar] = useState<{ readonly cambio: T } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const enfocar = useCallback((parrafo: HTMLParagraphElement | null) => parrafo?.focus(), []);

  function revisar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cambio = leer(new FormData(e.currentTarget));
    setAviso(null);
    setError(cambio === null ? 'Revisa los datos.' : null);
    if (cambio !== null) setPorConfirmar({ cambio });
  }

  async function confirmar() {
    if (!porConfirmar) return;
    setOcupado(true);
    setError(null);
    try {
      await guardar(porConfirmar.cambio);
      setPorConfirmar(null);
      setAviso('Cambio guardado.');
    } catch (fallo) {
      setError(textoError(fallo));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <h3 className="font-heading text-xl font-semibold">{titulo}</h3>
      <form aria-label={titulo} onSubmit={revisar}>
        <fieldset disabled={porConfirmar !== null} className="grid gap-3 sm:grid-cols-2">
          {children}
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span>Motivo</span>
            <Input name="motivo" minLength={3} maxLength={500} required />
          </label>
          {!porConfirmar && (
            <Button type="submit" className="w-fit">
              Revisar cambio
            </Button>
          )}
        </fieldset>
      </form>
      {porConfirmar && (
        <div className="space-y-3 rounded-lg border border-primary/25 bg-primary/5 p-4">
          <p ref={enfocar} tabIndex={-1} className="text-sm focus:outline-none">
            {efecto(porConfirmar.cambio)}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={ocupado} onClick={() => void confirmar()}>
              {ocupado ? 'Guardando…' : 'Confirmar cambio'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={ocupado}
              onClick={() => setPorConfirmar(null)}
            >
              Volver a editar
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {aviso && (
        <p role="status" className="text-sm">
          {aviso}
        </p>
      )}
    </section>
  );
}

function EditorPlan({ plan, guardar }: { readonly plan: PlanPublico; readonly guardar: Guardar }) {
  return (
    <FormularioConfirmado<CambiarPlanCatalogo>
      titulo={`Plan ${plan.nombre}`}
      leer={leerPlan}
      guardar={(cambio) => guardar(`/planes/${plan.plan}`, cambio)}
      efecto={(cambio) =>
        `La web pública mostrará ${formatoPesos(cambio.precioMensualCop)} COP al mes para el plan ${cambio.nombre}. ` +
        'Los periodos pagados y los cobros que ya comenzaron conservan su precio y sus límites. ' +
        'Los talleres en prueba o gratuitos sin periodo pagado toman los límites nuevos al guardar.'
      }
    >
      <label className="flex flex-col gap-1 text-sm">
        <span>Nombre</span>
        <Input name="nombre" defaultValue={plan.nombre} minLength={2} maxLength={40} required />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span>Precio mensual en COP, IVA incluido</span>
        <Input
          name="precioMensualCop"
          type="number"
          min={1}
          max={100_000_000}
          defaultValue={plan.precioMensualCop}
          required
        />
      </label>
      <CamposLimites plan={plan} />
    </FormularioConfirmado>
  );
}

function EditorPrueba({
  prueba,
  guardar,
}: {
  readonly prueba: CatalogoPanel['prueba'];
  readonly guardar: Guardar;
}) {
  const nombres = useNombresPlan();
  return (
    <FormularioConfirmado<CambiarCondicionesPrueba>
      titulo="Prueba de los talleres nuevos"
      leer={(f) => {
        const datos = cambiarCondicionesPrueba.safeParse({
          plan: f.get('plan'),
          dias: Number(f.get('dias')),
          motivo: f.get('motivo'),
        });
        return datos.success ? datos.data : null;
      }}
      guardar={(cambio) => guardar('/prueba', cambio)}
      efecto={({ plan, dias }) =>
        dias === 0
          ? 'Los talleres nuevos se crean sin prueba y se activan al pagar. Las pruebas actuales no cambian.'
          : `Los talleres nuevos tendrán ${dias} días de prueba con el plan ${nombres[plan]}. Las pruebas actuales no cambian.`
      }
    >
      <label className="flex flex-col gap-1 text-sm">
        Plan de la prueba
        <select name="plan" defaultValue={prueba.plan} className={CLASE_SELECT}>
          {planTaller.options.map((plan) => (
            <option key={plan} value={plan}>
              {nombres[plan]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span>Días de prueba (0 = sin prueba)</span>
        <Input name="dias" type="number" min={0} max={365} defaultValue={prueba.dias} required />
      </label>
    </FormularioConfirmado>
  );
}
