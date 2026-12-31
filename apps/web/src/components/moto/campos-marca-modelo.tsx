'use client';

import {
  type ModeloSugerido,
  modeloSugerido,
  type TipoMotor,
  type TipoVehiculo,
} from '@tallerlab/contracts';
import { useEffect, useId, useState } from 'react';
import { z } from 'zod';
import { Campo } from '@/components/configuracion/campo';
import { peticion } from '@/lib/api';
import { useSesion } from '@/lib/sesion';
import { useTaller } from '@/lib/taller';
import { motorProbable, tipoProbable } from '@/lib/vehiculos';
import { BuscarVehiculo } from './buscar-vehiculo';
import { CamposMotor, type MotorEscogido } from './campos-motor';

interface Valores {
  readonly marca?: string;
  readonly modelo?: string;
  readonly anio?: number | null;
  readonly motor?: TipoMotor | null;
  readonly cilindraje?: number | null;
}

/** Para qué se pide cada dato, cuando quien reserva no tiene cuenta. */
interface Ayudas {
  readonly marca: string;
  readonly modelo: string;
  readonly cilindraje: string;
}

const igual = (a: string, b: string) =>
  a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ');

const EJEMPLO = {
  MOTO: { marca: 'Kuntur', modelo: 'KMAX 155', busqueda: 'kmax' },
  CARRO: { marca: 'Ribera', modelo: 'Lagos', busqueda: 'pica' },
} as const;

/** Sin saber el tipo, sirven todos. */
export function modelosDelTipo(
  catalogo: readonly ModeloSugerido[],
  tipo: TipoVehiculo | null,
): readonly ModeloSugerido[] {
  return tipo ? catalogo.filter((m) => m.tipo === tipo) : catalogo;
}

/** Modelos sugeridos para la marca escrita. */
export function modelosDeMarca(
  catalogo: readonly ModeloSugerido[],
  marca: string,
): ModeloSugerido[] {
  return marca.trim() ? catalogo.filter((m) => igual(m.marca, marca)) : [];
}

/**
 * Buscador y, debajo, marca, modelo, año, motor y cilindraje. Al escoger un vehículo se llenan
 * menos el año, y cada uno se puede corregir o escribir a mano. Las sugerencias salen de los modelos conocidos y de los ya registrados, y son
 * del tipo que dice la placa.
 */
export function CamposMarcaModelo({
  placa,
  moto,
  anioOpcional = false,
  invitado,
}: {
  readonly placa: string;
  readonly moto?: Valores;
  /** Al reservar por primera vez el año puede no saberse; recepción lo completa. */
  readonly anioOpcional?: boolean;
  /** Reserva sin cuenta: no pide el año y explica cada dato. */
  readonly invitado?: Ayudas;
}) {
  const { api } = useSesion();
  const listaMarcas = useId();
  const listaModelos = useId();
  const [catalogo, setCatalogo] = useState<readonly ModeloSugerido[] | null>(null);
  const [marca, setMarca] = useState(moto?.marca ?? '');
  const [modelo, setModelo] = useState(moto?.modelo ?? '');
  // Null: nadie los ha tocado y se toman del modelo escrito, aunque la lista llegue después.
  const [motor, setMotor] = useState<MotorEscogido | null>(moto ? (moto.motor ?? '') : null);
  const [cilindraje, setCilindraje] = useState<string | null>(
    moto ? (moto.cilindraje?.toString() ?? '') : null,
  );

  const sinCuenta = invitado !== undefined;

  // Sin sugerencias el formulario sirve igual: el error no se muestra.
  useEffect(() => {
    const lista = z.array(modeloSugerido);
    const pedido = sinCuenta
      ? peticion('/motos/modelos/publicos', lista)
      : api('/motos/modelos', lista);
    pedido.then(setCatalogo, () => setCatalogo([]));
  }, [api, sinCuenta]);

  const tipo = tipoProbable(placa, useTaller()?.vehiculos ?? 'AMBOS');
  const sugeridos = modelosDelTipo(catalogo ?? [], tipo);
  const marcas = [...new Set(sugeridos.map((m) => m.marca))];
  const modelos = modelosDeMarca(sugeridos, marca);
  const ejemplo = EJEMPLO[tipo ?? 'MOTO'];

  const actual = modelos.find((m) => igual(m.modelo, modelo));

  function llenarMotor(escogido: ModeloSugerido) {
    setCilindraje(escogido.cilindraje?.toString() ?? '');
    setMotor(escogido.motor);
  }

  function alEscoger(escogido: ModeloSugerido) {
    setMarca(escogido.marca);
    setModelo(escogido.modelo);
    llenarMotor(escogido);
  }

  function alEscribirModelo(valor: string) {
    setModelo(valor);
    const encontrado = modelos.find((m) => igual(m.modelo, valor));
    if (encontrado) llenarMotor(encontrado);
  }

  return (
    <>
      <BuscarVehiculo
        catalogo={catalogo && sugeridos}
        ejemplo={ejemplo.busqueda}
        alEscoger={alEscoger}
      />
      <Campo
        etiqueta="Marca"
        name="marca"
        list={listaMarcas}
        autoComplete="off"
        placeholder={ejemplo.marca}
        value={marca}
        onChange={(e) => setMarca(e.target.value)}
        ayuda={invitado?.marca}
        required
      />
      <datalist id={listaMarcas}>
        {marcas.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
      <Campo
        etiqueta="Modelo"
        name="modelo"
        list={listaModelos}
        autoComplete="off"
        placeholder={modelos[0]?.modelo ?? ejemplo.modelo}
        value={modelo}
        onChange={(e) => alEscribirModelo(e.target.value)}
        ayuda={invitado?.modelo}
        required
      />
      <datalist id={listaModelos}>
        {modelos.map((m) => (
          <option key={m.modelo} value={m.modelo} />
        ))}
      </datalist>
      {!invitado && (
        <Campo
          etiqueta={anioOpcional ? 'Año (si lo sabes)' : 'Año'}
          name="anio"
          type="number"
          inputMode="numeric"
          min={1950}
          max={new Date().getFullYear() + 1}
          defaultValue={moto?.anio ?? undefined}
          required={!anioOpcional}
        />
      )}
      <CamposMotor
        tipo={tipo}
        motor={motorProbable(motor ?? actual?.motor ?? null, tipo)}
        alCambiarMotor={setMotor}
        cilindraje={cilindraje ?? actual?.cilindraje?.toString() ?? ''}
        alCambiarCilindraje={setCilindraje}
        opciones={actual?.cilindraje ? [actual.cilindraje, ...actual.otrosCilindrajes] : []}
        {...(invitado ? { ayuda: invitado.cilindraje } : {})}
        sinDato={moto !== undefined && !moto.motor}
      />
    </>
  );
}
