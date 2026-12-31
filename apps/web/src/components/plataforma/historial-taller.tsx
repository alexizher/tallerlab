'use client';

import {
  type AvisoPanel,
  avisosPanel,
  cambiosPanel,
  type CobroPanel,
  cobrosPanel,
  type FichaPanelPlataforma,
} from '@tallerlab/contracts';
import { type ReactNode, useEffect, useState } from 'react';
import type { z } from 'zod';
import { ErrorApi, peticion } from '@/lib/api';
import { formatoPesos } from '@/lib/formato';
import { useNombresPlan } from './catalogo-contexto';
import { FECHA, RUTA, textoError } from './comun';
import { Historial } from './historial';
import { Paginacion } from '@/components/paginacion';
import { Pestanas } from './pestanas';

const LISTAS = [
  ['cobros', 'Cobros'],
  ['avisos', 'Avisos enviados'],
  ['cambios', 'Cambios de soporte'],
] as const;

const ESTADO_COBRO: Record<CobroPanel['estado'], string> = {
  PENDIENTE: 'Pendiente',
  APROBADO: 'Aprobado',
  RECHAZADO: 'Rechazado',
  FALLIDO: 'Fallido',
};

const AVISOS: Readonly<Record<string, string>> = {
  PENDIENTE: 'Pago en confirmación',
  FALLO: 'Pago rechazado',
  ABANDONADO: 'Pago sin terminar',
  APROBADO: 'Pago aprobado',
  PRUEBA_3_DIAS: 'Faltan 3 días de prueba',
  PRUEBA_1_DIA: 'Falta 1 día de prueba',
  SOLO_LECTURA: 'Pasó a solo lectura',
  TARJETA_VENCE: 'Tarjeta vencida para el próximo cobro',
  RENOVACION: 'Renovación automática próxima',
  TERMINA: 'Suscripción por terminar',
};

const CANALES: Record<AvisoPanel['canales'][number], string> = {
  TALLER: 'correo al taller',
  PLATAFORMA: 'correo a TallerLab',
  TELEGRAM: 'Telegram',
};

interface ListaProps {
  readonly ficha: FichaPanelPlataforma;
  readonly token: string;
  readonly salir: () => void;
}

/** Cobros, avisos y cambios de un taller; cada lista pide solo la página que se ve. */
export function HistorialTaller(props: ListaProps) {
  const [lista, setLista] = useState<(typeof LISTAS)[number][0]>('cobros');
  const nombres = useNombresPlan();
  return (
    <section
      aria-label="Historial del taller"
      className="space-y-4 rounded-xl border bg-card p-4 sm:p-5"
    >
      <Pestanas
        nombre="Listas del historial"
        opciones={LISTAS}
        actual={lista}
        alElegir={setLista}
      />
      {lista === 'cobros' && (
        <PorPaginas
          {...props}
          lista="cobros"
          contrato={cobrosPanel}
          vacio="Sin cobros registrados."
        >
          {(cobros) => (
            <ul className="divide-y text-sm">
              {cobros.map((c) => (
                <li key={c.bill} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5">
                  <div className="min-w-0">
                    <p className="font-medium tabular-nums">
                      {formatoPesos(c.valorCop)} · {ESTADO_COBRO[c.estado]}
                    </p>
                    <p className="break-all text-muted-foreground">
                      Plan {nombres[c.plan]} · {c.bill}
                    </p>
                  </div>
                  <p className="text-muted-foreground tabular-nums">{FECHA(c.creadoEn)}</p>
                </li>
              ))}
            </ul>
          )}
        </PorPaginas>
      )}
      {lista === 'avisos' && (
        <PorPaginas {...props} lista="avisos" contrato={avisosPanel} vacio="Sin avisos enviados.">
          {(avisos) => (
            <ul className="divide-y text-sm">
              {avisos.map((a) => (
                <li
                  key={`${a.tipo}|${a.bill}|${a.enviadoEn}`}
                  className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{AVISOS[a.tipo] ?? a.tipo.replaceAll('_', ' ')}</p>
                    <p className="text-muted-foreground">
                      Por {a.canales.map((canal) => CANALES[canal]).join(' y ')}
                    </p>
                  </div>
                  <p className="text-muted-foreground tabular-nums">{FECHA(a.enviadoEn)}</p>
                </li>
              ))}
            </ul>
          )}
        </PorPaginas>
      )}
      {lista === 'cambios' && (
        <PorPaginas
          {...props}
          lista="cambios"
          contrato={cambiosPanel}
          vacio="Sin cambios registrados."
        >
          {(cambios) => <Historial intervenciones={cambios} />}
        </PorPaginas>
      )}
    </section>
  );
}

interface Pagina<T> {
  readonly filas: readonly T[];
  readonly pagina: number;
  readonly total: number;
  readonly porPagina: number;
}

function PorPaginas<T>({
  ficha,
  token,
  salir,
  lista,
  contrato,
  vacio,
  children,
}: ListaProps & {
  readonly lista: string;
  readonly contrato: z.ZodType<Pagina<T>>;
  readonly vacio: string;
  readonly children: (filas: readonly T[]) => ReactNode;
}) {
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<Pagina<T> | null>(null);
  const [error, setError] = useState<string | null>(null);

  // `ficha` cambia cuando se guarda algo: la lista se vuelve a pedir.
  useEffect(() => {
    let vigente = true;
    const ruta = `${RUTA}/talleres/${ficha.taller.id}/historial/${lista}?pagina=${pagina}`;
    peticion(ruta, contrato, { token }).then(
      (recibidos) => {
        if (!vigente) return;
        setDatos(recibidos);
        setError(null);
      },
      (fallo: unknown) => {
        if (!vigente) return;
        if (fallo instanceof ErrorApi && fallo.status === 401) salir();
        else setError(textoError(fallo));
      },
    );
    return () => {
      vigente = false;
    };
  }, [contrato, ficha, lista, pagina, salir, token]);

  if (error)
    return (
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    );
  if (!datos)
    return (
      <p role="status" className="text-sm">
        Cargando…
      </p>
    );
  return (
    <>
      {datos.total === 0 ? (
        <p className="text-sm text-muted-foreground">{vacio}</p>
      ) : (
        children(datos.filas)
      )}
      <Paginacion
        nombre="Páginas del historial"
        pagina={datos.pagina}
        total={datos.total}
        porPagina={datos.porPagina}
        alIr={setPagina}
      />
    </>
  );
}
