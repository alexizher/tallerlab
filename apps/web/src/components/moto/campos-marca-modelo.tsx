'use client';

import {
  type ModeloMoto,
  modeloMoto,
  type TipoMotor,
  type TipoVehiculo,
} from '@tallerlab/contracts';
import { useEffect, useId, useState } from 'react';
import { z } from 'zod';
import { Campo } from '@/components/configuracion/campo';
import { useSesion } from '@/lib/sesion';
import { useTaller } from '@/lib/taller';
import { motorProbable, tipoProbable } from '@/lib/vehiculos';
import { CamposMotor, type MotorEscogido } from './campos-motor';

interface Valores {
  readonly marca?: string;
  readonly modelo?: string;
  readonly anio?: number | null;
  readonly motor?: TipoMotor | null;
  readonly cilindraje?: number | null;
}

const igual = (a: string, b: string) =>
  a.trim().toLowerCase().replace(/\s+/g, ' ') === b.trim().toLowerCase().replace(/\s+/g, ' ');

const EJEMPLO = {
  MOTO: { marca: 'Kuntur', modelo: 'KMAX 155' },
  CARRO: { marca: 'Ribera', modelo: 'Lagos' },
} as const;

/** Sin saber el tipo, sirven todos. */
export function modelosDelTipo(
  catalogo: readonly ModeloMoto[],
  tipo: TipoVehiculo | null,
): readonly ModeloMoto[] {
  return tipo ? catalogo.filter((m) => m.tipo === tipo) : catalogo;
}

/** Modelos sugeridos para la marca escrita. */
export function modelosDeMarca(catalogo: readonly ModeloMoto[], marca: string): ModeloMoto[] {
  return marca.trim() ? catalogo.filter((m) => igual(m.marca, marca)) : [];
}

/**
 * Marca, modelo, año, motor y cilindraje. La marca sugiere sus modelos y el modelo elegido
 * llena los dos últimos. Las sugerencias salen de los modelos conocidos y de los ya registrados, y son
 * del tipo que dice la placa.
 */
export function CamposMarcaModelo({
  placa,
  moto,
  anioOpcional = false,
}: {
  readonly placa: string;
  readonly moto?: Valores;
  /** Al reservar por primera vez el año puede no saberse; recepción lo completa. */
  readonly anioOpcional?: boolean;
}) {
  const { api } = useSesion();
  const listaMarcas = useId();
  const listaModelos = useId();
  const [catalogo, setCatalogo] = useState<readonly ModeloMoto[]>([]);
  const [marca, setMarca] = useState(moto?.marca ?? '');
  // Null: nadie ha escogido todavía.
  const [motor, setMotor] = useState<MotorEscogido | null>(moto ? (moto.motor ?? '') : null);
  const [cilindraje, setCilindraje] = useState(moto?.cilindraje?.toString() ?? '');

  // Sin sugerencias el formulario sirve igual: el error no se muestra.
  useEffect(() => {
    api('/motos/modelos', z.array(modeloMoto)).then(setCatalogo, () => undefined);
  }, [api]);

  const tipo = tipoProbable(placa, useTaller()?.vehiculos ?? 'AMBOS');
  const sugeridos = modelosDelTipo(catalogo, tipo);
  const marcas = [...new Set(sugeridos.map((m) => m.marca))];
  const modelos = modelosDeMarca(sugeridos, marca);
  const ejemplo = EJEMPLO[tipo ?? 'MOTO'];

  function alElegirModelo(valor: string) {
    const encontrado = modelos.find((m) => igual(m.modelo, valor));
    if (!encontrado) return;
    setCilindraje(encontrado.cilindraje?.toString() ?? '');
    if (encontrado.motor) setMotor(encontrado.motor);
  }

  return (
    <>
      <Campo
        etiqueta="Marca"
        name="marca"
        list={listaMarcas}
        autoComplete="off"
        placeholder={ejemplo.marca}
        value={marca}
        onChange={(e) => setMarca(e.target.value)}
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
        defaultValue={moto?.modelo}
        onChange={(e) => alElegirModelo(e.target.value)}
        ayuda={modelos.length > 0 ? 'Elige de la lista o escríbelo si no está.' : undefined}
        required
      />
      <datalist id={listaModelos}>
        {modelos.map((m) => (
          <option key={m.modelo} value={m.modelo} />
        ))}
      </datalist>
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
      <CamposMotor
        tipo={tipo}
        motor={motorProbable(motor, tipo)}
        alCambiarMotor={setMotor}
        cilindraje={cilindraje}
        alCambiarCilindraje={setCilindraje}
        sinDato={moto !== undefined && !moto.motor}
      />
    </>
  );
}
