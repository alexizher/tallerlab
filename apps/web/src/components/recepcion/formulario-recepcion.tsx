'use client';

import {
  ESTADOS_CHECKLIST,
  type FallaConocida,
  fallaConocida,
  type GarantiaMoto,
  garantiaMoto,
  NIVELES_GASOLINA,
  type TipoMotor,
} from '@tallerlab/contracts';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Placa } from '@/components/placa';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCola } from '@/lib/cola';
import { useSesion } from '@/lib/sesion';
import { cn } from '@/lib/utils';
import { cuerpoPagoRecepcion, type PagoRecepcion } from '@/lib/pagos';
import { Firma } from './firma';
import { PagoEnRecepcion } from './pago-recepcion';
import { RegresosPendientes } from './regresos-pendientes';
import { RevisionQueToca } from './revision-que-toca';
import { reducirImagen } from '@/lib/reducir-imagen';
import { puntosDeRecepcion } from '@/lib/vehiculos';

const NOMBRE_ESTADO: Record<(typeof ESTADOS_CHECKLIST)[number], string> = {
  BIEN: 'Bien',
  DANO: 'Daño',
  NO_APLICA: 'No aplica',
};
const NOMBRE_GASOLINA: Record<number, string> = {
  0: 'Vacío',
  25: '1/4',
  50: '1/2',
  75: '3/4',
  100: 'Lleno',
};

interface Punto {
  readonly item: string;
  readonly estado: (typeof ESTADOS_CHECKLIST)[number];
  readonly nota: string;
  readonly foto: File | null;
}

export interface MotoRecepcion {
  readonly id: string;
  readonly placa: string;
  readonly kmActual: number;
  readonly descripcion: string;
  readonly motor: TipoMotor | null;
}

interface Props {
  readonly moto: MotoRecepcion;
  readonly reservaId?: string;
  readonly cotizacionId?: string;
  readonly paqueteId?: string;
  /** Entra por una falla: se pide lo que reporta el cliente y no hay paquete. */
  readonly porFalla?: boolean;
  /** Lo que el cliente escribió al reservar la revisión. */
  readonly fallaInicial?: string;
  readonly servicio: string;
}

const MIN_FALLA = 5;

export function FormularioRecepcion({
  moto,
  reservaId,
  cotizacionId,
  paqueteId,
  porFalla,
  fallaInicial,
  servicio,
}: Props) {
  const { api } = useSesion();
  const { enviarOEncolar } = useCola();
  const [garantias, setGarantias] = useState<readonly GarantiaMoto[]>([]);
  const [fallas, setFallas] = useState<readonly FallaConocida[]>([]);
  const [falla, setFalla] = useState(fallaInicial ?? '');

  useEffect(() => {
    api(`/motos/${moto.id}/garantias`, z.array(garantiaMoto)).then(setGarantias, () =>
      setGarantias([]),
    );
    api(`/fallas-conocidas?motoId=${moto.id}`, z.array(fallaConocida)).then(setFallas, () =>
      setFallas([]),
    );
  }, [api, moto.id]);
  const router = useRouter();
  const [km, setKm] = useState(String(moto.kmActual));
  const esElectrico = moto.motor === 'ELECTRICO';
  // En un eléctrico es el porcentaje de batería.
  const [gasolina, setGasolina] = useState<number | null>(null);
  const [puntos, setPuntos] = useState<readonly Punto[]>(
    puntosDeRecepcion(moto.placa).map((item) => ({ item, estado: 'BIEN', nota: '', foto: null })),
  );
  const [firma, setFirma] = useState<Blob | null>(null);
  const [pago, setPago] = useState<PagoRecepcion>({
    medioPrevisto: null,
    anticipo: '',
    metodoAnticipo: 'EFECTIVO',
  });
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cambiar = (i: number, cambio: Partial<Punto>) =>
    setPuntos((actual) => actual.map((p, j) => (j === i ? { ...p, ...cambio } : p)));

  const faltantes = [
    porFalla && falla.trim().length < MIN_FALLA && 'lo que reporta el cliente',
    gasolina === null && (esElectrico ? 'el porcentaje de batería' : 'el nivel de gasolina'),
    puntos.some((p) => p.estado === 'DANO' && !p.foto) && 'la foto de cada daño',
    !firma && 'la firma del cliente',
  ].filter(Boolean);

  async function guardar() {
    if (faltantes.length > 0 || gasolina === null || !firma) return;
    setEnviando(true);
    setError(null);
    const formulario = new FormData();
    formulario.append(
      'datos',
      JSON.stringify({
        motoId: moto.id,
        ...(cotizacionId
          ? { cotizacionId }
          : reservaId
            ? { reservaId }
            : porFalla
              ? {}
              : { paqueteId }),
        ...(porFalla ? { fallaReportada: falla.trim() } : {}),
        kmIngreso: Number(km),
        gasolina,
        checklist: puntos.map(({ item, estado, nota }) => ({
          item,
          estado,
          ...(nota.trim() ? { nota: nota.trim() } : {}),
        })),
        ...cuerpoPagoRecepcion(pago),
      }),
    );
    formulario.append('firma', firma, 'firma.png');
    puntos.forEach((p, i) => p.foto && formulario.append(`foto_${i}`, p.foto));
    try {
      const resultado = await enviarOEncolar(
        `Recepción de ${moto.placa}`,
        '/ordenes/recepcion',
        z.object({ id: z.string(), numero: z.number() }),
        { metodo: 'POST', cuerpo: formulario },
      );
      // Sin red, la recepción queda en cola con sus fotos y la firma; el tablero lo avisa.
      router.push(resultado.encolada ? '/taller' : `/taller/ordenes/${resultado.datos.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar la recepción');
      setEnviando(false);
    }
  }

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <div className="flex flex-wrap items-center gap-4">
        <Placa placa={moto.placa} size="lg" className="text-5xl" />
        <div>
          <p className="font-heading text-2xl font-semibold">{moto.descripcion}</p>
          <p className="text-muted-foreground">{servicio}</p>
        </div>
      </div>

      <RegresosPendientes motoId={moto.id} />
      {garantias.length > 0 && <AvisoGarantias garantias={garantias} />}
      {fallas.length > 0 && <AvisoFallas fallas={fallas} modelo={moto.descripcion} />}

      {porFalla && (
        <section className="flex flex-col gap-1.5">
          <Label htmlFor="falla" className="font-heading text-2xl font-bold">
            Qué reporta el cliente
          </Label>
          <textarea
            id="falla"
            value={falla}
            onChange={(e) => setFalla(e.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Ej.: suena el motor y pierde fuerza en subida"
            className="rounded-md border bg-background px-3 py-2 text-base"
          />
          <p className="text-sm text-muted-foreground">
            El mecánico lo ve en la orden. Repuestos y mano de obra se cotizan al cliente después
            del diagnóstico.
          </p>
        </section>
      )}

      <section className="grid gap-6 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="km">Kilometraje</Label>
          <Input
            id="km"
            type="number"
            inputMode="numeric"
            min={moto.kmActual}
            value={km}
            onChange={(e) => setKm(e.target.value)}
            className="h-12 text-lg"
          />
          <p className="text-sm text-muted-foreground">
            Último registrado: {moto.kmActual.toLocaleString('es-CO')} km
          </p>
        </div>
        {esElectrico ? (
          <NivelBateria alCambiar={setGasolina} />
        ) : (
          <NivelGasolina valor={gasolina} alCambiar={setGasolina} />
        )}
      </section>

      {km.trim() && <RevisionQueToca motoId={moto.id} km={Number(km)} />}

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-2xl font-bold">Estado al recibir</h2>
        <p className="text-muted-foreground">
          Cada daño lleva foto: así queda claro lo que ya traía el vehículo.
        </p>
        <ul className="flex flex-col divide-y divide-border rounded-xl bg-card">
          {puntos.map((p, i) => (
            <li key={p.item} className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-medium">{p.item}</span>
                <div
                  role="group"
                  aria-label={`Estado de ${p.item}`}
                  className="flex rounded-lg bg-muted p-1"
                >
                  {ESTADOS_CHECKLIST.map((estado) => (
                    <button
                      key={estado}
                      type="button"
                      aria-pressed={p.estado === estado}
                      onClick={() => cambiar(i, { estado })}
                      className={cn(
                        'rounded-md px-3 py-2 text-sm',
                        p.estado === estado && 'bg-card font-semibold shadow-sm',
                        p.estado === estado && estado === 'DANO' && 'text-estado-alerta',
                      )}
                    >
                      {NOMBRE_ESTADO[estado]}
                    </button>
                  ))}
                </div>
              </div>
              {p.estado === 'DANO' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    aria-label={`Qué daño tiene: ${p.item}`}
                    placeholder="Qué tiene (rayón, golpe, roto…)"
                    value={p.nota}
                    onChange={(e) => cambiar(i, { nota: e.target.value })}
                  />
                  <label className="flex cursor-pointer items-center gap-3 rounded-md bg-muted px-3 py-2 text-sm">
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="sr-only"
                      onChange={(e) => {
                        const foto = e.target.files?.[0];
                        if (!foto) return cambiar(i, { foto: null });
                        void reducirImagen(foto).then((reducida) => cambiar(i, { foto: reducida }));
                      }}
                    />
                    <span className="font-medium">{p.foto ? 'Cambiar foto' : 'Tomar foto'}</span>
                    <span className="truncate text-muted-foreground">
                      {p.foto?.name ?? 'Obligatoria'}
                    </span>
                  </label>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <PagoEnRecepcion valor={pago} alCambiar={setPago} />

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-2xl font-bold">Firma del cliente</h2>
        <p className="text-muted-foreground">
          El cliente confirma el estado en que entrega el vehículo.
        </p>
        <Firma alCambiar={setFirma} />
      </section>

      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Button
          size="lg"
          className="h-12 px-6"
          disabled={faltantes.length > 0 || enviando}
          onClick={() => void guardar()}
        >
          {enviando ? 'Guardando…' : cotizacionId ? 'Crear orden' : 'Recibir el vehículo'}
        </Button>
        {faltantes.length > 0 && (
          <p className="text-sm text-muted-foreground">Falta {faltantes.join(', ')}.</p>
        )}
      </div>
    </div>
  );
}

function AvisoGarantias({ garantias }: { readonly garantias: readonly GarantiaMoto[] }) {
  return (
    <section
      role="status"
      className="rounded-md border border-amber-500 bg-amber-50 p-4 text-amber-950"
    >
      <h2 className="font-heading text-lg font-semibold">Este vehículo tiene garantía vigente</h2>
      <ul className="mt-2 list-disc pl-5 text-sm">
        {garantias.map((g, i) => (
          <li key={`${g.tipo}-${g.descripcion}-${i}`}>
            {g.tipo === 'REPUESTO' ? 'Repuesto' : 'Trabajo'}: {g.descripcion}
            {g.ordenNumero !== null && ` (orden ${g.ordenNumero})`}, hasta {g.hasta}
            {g.diasRestantes === 0 ? ', vence hoy' : `, quedan ${g.diasRestantes} días`}
          </li>
        ))}
      </ul>
    </section>
  );
}

function AvisoFallas({
  fallas,
  modelo,
}: {
  readonly fallas: readonly FallaConocida[];
  readonly modelo: string;
}) {
  return (
    <section role="status" className="rounded-md border border-sky-600 bg-sky-50 p-4 text-sky-950">
      <h2 className="font-heading text-lg font-semibold">Fallas ya vistas en {modelo}</h2>
      <ul className="mt-2 list-disc pl-5 text-sm">
        {fallas.map((f) => (
          <li key={f.id}>
            {f.descripcion}
            {f.veces > 1 && ` (${f.veces} veces)`}
            {f.solucion && `. Solución: ${f.solucion}`}
          </li>
        ))}
      </ul>
    </section>
  );
}

function NivelGasolina({
  valor,
  alCambiar,
}: {
  readonly valor: number | null;
  readonly alCambiar: (nivel: number) => void;
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">Gasolina</legend>
      <div className="grid grid-cols-5 gap-1 rounded-lg bg-muted p-1">
        {NIVELES_GASOLINA.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={valor === n}
            onClick={() => alCambiar(n)}
            className={cn(
              'rounded-md py-2.5 text-sm',
              valor === n && 'bg-card font-semibold shadow-sm',
            )}
          >
            {NOMBRE_GASOLINA[n]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function NivelBateria({ alCambiar }: { readonly alCambiar: (nivel: number | null) => void }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor="bateria">Batería (%)</Label>
      <Input
        id="bateria"
        type="number"
        inputMode="numeric"
        min={0}
        max={100}
        onChange={(e) => {
          const { value, validity } = e.target;
          alCambiar(value !== '' && validity.valid ? Number(value) : null);
        }}
        className="h-12 text-lg"
      />
      <p className="text-sm text-muted-foreground">Entre 0 y 100, como lo muestra el tablero.</p>
    </div>
  );
}
