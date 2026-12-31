'use client';

import { type FichaTecnica, fichaTecnica, idFicha } from '@tallerlab/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { useSesion } from '@/lib/sesion';
import { Valor } from './dato-grande';
import { mencionaKit } from './kit';
import { KitDeArrastre } from './kit-de-arrastre';
import { revisionQueToca } from './revisiones';
import { direccionDeFicha, type VistaDeFicha } from './ubicacion';
import { datosRapidos, llevaKit, nombreCorto, trabajosDeRevision } from './vista';

const ATAJOS: readonly { vista: VistaDeFicha; nombre: string }[] = [
  { vista: 'torques', nombre: 'Torques' },
  { vista: 'revision', nombre: 'Revisión' },
  { vista: 'kit', nombre: 'Kit' },
  { vista: 'mas', nombre: 'Más' },
];

/** El nombre suelto no basta fuera de su grupo: "Referencia" es la de la bujía. */
function conGrupo({ grupo, nombre }: FichaTecnica['datos'][number]): string {
  if (grupo === 'Llantas') return nombre;
  const corto = nombreCorto(nombre);
  const pieza = grupo === 'Aceite de motor' ? 'Aceite' : grupo;
  return `${pieza}: ${corto.charAt(0).toLowerCase()}${corto.slice(1)}`;
}

/** Lo que se cambia en la revisión que le toca por kilometraje. */
function LeToca({ ficha, km }: { readonly ficha: FichaTecnica; readonly km: number }) {
  const revision = revisionQueToca(ficha.mantenimiento, km);
  if (!revision) return null;
  const [actual, tareas] = revision;
  const cambios = trabajosDeRevision(tareas).find((g) => g.titulo === 'Se cambia')?.trabajos ?? [];
  return (
    <div className="bg-accent px-4 py-3">
      <p className="font-medium text-primary">
        Entró con {km.toLocaleString('es-CO')} km: revisión de {actual.toLocaleString('es-CO')}
      </p>
      <p className="font-heading text-2xl leading-tight font-medium">
        {cambios.length > 0
          ? `Se cambia: ${cambios.map((c) => c.texto).join(', ')}`
          : 'No hay piezas por cambiar, solo revisar y ajustar'}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        Confirma con el cliente si ya se la hicieron.
      </p>
    </div>
  );
}

/** El vehículo no dice año o cilindraje y hay una ficha por motor. */
function EscogerMotor({
  fichas,
  alElegir,
}: {
  readonly fichas: readonly FichaTecnica[];
  readonly alElegir: (id: string) => void;
}) {
  return (
    <section aria-label="Ficha técnica" className="flex flex-col gap-3 rounded-xl bg-card p-4">
      <h2 className="font-heading text-2xl leading-tight font-medium">
        Ficha técnica: ¿cuál es este {fichas[0]?.marca}?
      </h2>
      <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
        {fichas.map((f) => (
          <button
            key={idFicha(f)}
            type="button"
            onClick={() => alElegir(idFicha(f))}
            className="min-h-17 rounded-xl bg-accent px-3 font-heading text-2xl leading-tight font-medium text-primary active:bg-border"
          >
            {f.modelo}
          </button>
        ))}
      </div>
    </section>
  );
}

/** En la orden: lo que más se consulta del vehículo, a la vista, y un toque para lo demás. */
export function FichaDeLaMoto({
  ordenId,
  motoId,
  km,
  textoOrden,
}: {
  readonly ordenId: string;
  readonly motoId: string;
  readonly km: number;
  /** Falla, líneas y notas de la orden: si hablan del kit, el kit sale arriba sin abrir nada. */
  readonly textoOrden: string;
}) {
  const { api } = useSesion();
  const [fichas, setFichas] = useState<readonly FichaTecnica[] | null>(null);
  const [elegida, setElegida] = useState('');

  useEffect(() => {
    api(`/catalogos/fichas/moto?motoId=${motoId}`, z.array(fichaTecnica)).then(setFichas, () =>
      setFichas([]),
    );
  }, [api, motoId]);

  if (!fichas) return null;
  const ficha = fichas.find((f) => idFicha(f) === elegida) ?? fichas[0];
  if (!ficha) {
    return (
      <p className="text-sm text-muted-foreground">
        No hay ficha técnica de este modelo.{' '}
        <Link href={direccionDeFicha({})} className="underline">
          Buscar otra
        </Link>
      </p>
    );
  }
  // En un carro cambia el aceite según el motor: con varios posibles escoge quien lo tiene al frente.
  const porEscoger = ficha.tipo === 'CARRO' && fichas.length > 1 && !elegida;
  if (porEscoger) return <EscogerMotor fichas={fichas} alElegir={setElegida} />;
  const enlace = { orden: ordenId, ...(elegida && { ficha: elegida }) };
  return (
    <>
      {mencionaKit(textoOrden) && llevaKit(ficha) && <KitDeArrastre ficha={ficha} />}
      <section aria-label="Ficha técnica" className="overflow-hidden rounded-xl bg-card">
        <Link href={direccionDeFicha(enlace)} className="block bg-grafito px-4 py-3 text-white">
          <span className="text-sm text-sidebar-foreground">Ficha técnica</span>
          <h2 className="font-heading text-3xl leading-none font-medium">
            {ficha.marca} {ficha.modelo}
          </h2>
        </Link>
        <LeToca ficha={ficha} km={km} />
        <dl className="grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
          {datosRapidos(ficha.datos).map((d) => (
            <div key={`${d.grupo} ${d.nombre}`} className="bg-card px-4 py-3">
              <dt className="text-sm text-muted-foreground">{conGrupo(d)}</dt>
              <dd>
                <Valor valor={d.valor} />
              </dd>
            </div>
          ))}
        </dl>
        <nav aria-label="Partes de la ficha" className="flex gap-px border-t bg-border">
          {ATAJOS.filter(({ vista }) => vista !== 'kit' || llevaKit(ficha)).map(
            ({ vista, nombre }) => (
              <Link
                key={vista}
                href={direccionDeFicha({ ...enlace, vista })}
                className="flex min-h-17 flex-1 items-center justify-center bg-card text-lg font-medium text-primary active:bg-accent"
              >
                {nombre}
              </Link>
            ),
          )}
        </nav>
      </section>
    </>
  );
}
