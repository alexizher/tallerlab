'use client';

import { type GrupoIngresos, type ReporteIngresos, reporteIngresos } from '@tallerlab/contracts';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatoPesos } from '@/lib/formato';
import { useSesion } from '@/lib/sesion';
import { Caja } from './caja';

/** Fecha de hoy en Colombia, en formato AAAA-MM-DD. */
const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });

export function PanelIngresos() {
  const { api, archivo } = useSesion();
  const [desde, setDesde] = useState(() => `${hoy().slice(0, 8)}01`);
  const [hasta, setHasta] = useState(hoy);
  const [reporte, setReporte] = useState<ReporteIngresos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rango = `desde=${desde}&hasta=${hasta}`;

  const cargar = useCallback(() => {
    api(`/ingresos?${rango}`, reporteIngresos).then(
      (r) => {
        setReporte(r);
        setError(null);
      },
      (e: unknown) => setError(e instanceof Error ? e.message : 'No se pudo cargar el reporte.'),
    );
  }, [api, rango]);

  useEffect(cargar, [cargar]);

  async function exportar() {
    try {
      const url = URL.createObjectURL(await archivo(`/ingresos/csv?${rango}`));
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = `ingresos-${desde}-a-${hasta}.csv`;
      enlace.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('No se pudo exportar el CSV.');
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-3xl font-semibold">Ingresos</h1>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Desde
          <input
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
            className="rounded-md border bg-background px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Hasta
          <input
            type="date"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
            className="rounded-md border bg-background px-3 py-2"
          />
        </label>
        <Button type="button" variant="outline" onClick={() => void exportar()}>
          Exportar CSV
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      {reporte && (
        <>
          <p className="text-sm text-muted-foreground">
            Órdenes cobradas en el rango: {reporte.ordenes}
          </p>
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
            <Cifra nombre="Total" valor={reporte.total} />
            <Cifra nombre="Mano de obra" valor={reporte.manoObra} />
            <Cifra nombre="Repuestos" valor={reporte.repuestos} />
            <Cifra nombre="Costo de repuestos" valor={reporte.costoRepuestos} />
            <Cifra nombre="Margen de repuestos" valor={reporte.margenRepuestos} />
          </dl>
          <Tabla titulo="Por mecánico" grupos={reporte.porMecanico} conCalificacion />
          <Tabla titulo="Por paquete" grupos={reporte.porPaquete} />
          <Caja caja={reporte.caja} />
        </>
      )}
    </div>
  );
}

function Cifra({ nombre, valor }: { readonly nombre: string; readonly valor: number }) {
  return (
    <div className="rounded-md border p-3">
      <dt className="text-sm text-muted-foreground">{nombre}</dt>
      <dd className="text-xl font-semibold">{formatoPesos(valor)}</dd>
    </div>
  );
}

function Tabla({
  titulo,
  grupos,
  conCalificacion = false,
}: {
  readonly titulo: string;
  readonly grupos: readonly GrupoIngresos[];
  readonly conCalificacion?: boolean;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-heading text-xl font-semibold">{titulo}</h2>
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            <th className="py-1 pr-3">Nombre</th>
            <th className="py-1 pr-3">Órdenes</th>
            <th className="py-1 pr-3">Total</th>
            {conCalificacion && <th className="py-1 pr-3">Calificación</th>}
          </tr>
        </thead>
        <tbody>
          {grupos.map((g) => (
            <tr key={g.nombre} className="border-t">
              <td className="py-1 pr-3">{g.nombre}</td>
              <td className="py-1 pr-3">{g.ordenes}</td>
              <td className="py-1 pr-3">{formatoPesos(g.total)}</td>
              {conCalificacion && (
                <td className="py-1 pr-3">
                  {g.calificacion === null ? (
                    <span className="text-muted-foreground">Sin encuestas</span>
                  ) : (
                    <>
                      {g.calificacion.toLocaleString('es-CO')} de 5{' '}
                      <span className="text-muted-foreground">
                        ({g.encuestas} {g.encuestas === 1 ? 'encuesta' : 'encuestas'})
                      </span>
                    </>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
