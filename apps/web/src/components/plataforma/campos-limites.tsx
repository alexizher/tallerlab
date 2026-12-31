'use client';

import { type FichaPanelPlataforma, funcionPlan, type LimitesPlan } from '@tallerlab/contracts';
import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { CLASE_SELECT, FUNCIONES, tope } from './comun';

function CampoTope({
  nombre,
  etiqueta,
  valor,
  delPlan,
}: {
  readonly nombre: 'usuarios' | 'bahias';
  readonly etiqueta: string;
  /** undefined = se hereda del plan. */
  readonly valor: number | null | undefined;
  /** Presente cuando el campo se puede dejar vacío para heredar. */
  readonly delPlan?: number | null;
}) {
  const [sinTope, setSinTope] = useState(valor === null);
  return (
    <div className="space-y-1 text-sm">
      <label className="flex flex-col gap-1">
        <span>{etiqueta}</span>
        <Input
          name={nombre}
          type="number"
          min={1}
          max={10_000}
          defaultValue={valor ?? ''}
          placeholder={delPlan === undefined ? undefined : `Del plan: ${tope(delPlan)}`}
          disabled={sinTope}
          required={delPlan === undefined}
        />
      </label>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          name={`${nombre}SinTope`}
          checked={sinTope}
          onChange={(e) => setSinTope(e.target.checked)}
        />
        {etiqueta} sin tope
      </label>
    </div>
  );
}

/** Límites de un plan, del catálogo o de un taller: todos los campos son obligatorios. */
export function CamposLimites({ plan }: { readonly plan: LimitesPlan }) {
  return (
    <>
      <CampoTope nombre="usuarios" etiqueta="Usuarios" valor={plan.usuarios} />
      <CampoTope nombre="bahias" etiqueta="Bahías" valor={plan.bahias} />
      <label className="flex flex-col gap-1 text-sm">
        <span>Mensajes de WhatsApp al mes</span>
        <Input
          name="whatsappMes"
          type="number"
          min={0}
          max={1_000_000}
          defaultValue={plan.whatsappMes}
          required
        />
      </label>
      <fieldset className="space-y-1 text-sm sm:col-span-2">
        <legend>Funciones incluidas</legend>
        {funcionPlan.options.map((funcion) => (
          <label key={funcion} className="flex items-center gap-2">
            <input
              type="checkbox"
              name={funcion}
              defaultChecked={plan.funciones.includes(funcion)}
            />
            {FUNCIONES[funcion]}
          </label>
        ))}
      </fieldset>
    </>
  );
}

/** Ajustes de un taller: lo que se deja vacío se hereda del plan. */
export function CamposAjustes({ limites }: { readonly limites: FichaPanelPlataforma['limites'] }) {
  const { ajustes, delPlan } = limites;
  return (
    <>
      <CampoTope
        nombre="usuarios"
        etiqueta="Usuarios"
        valor={ajustes.usuarios}
        delPlan={delPlan.usuarios}
      />
      <CampoTope
        nombre="bahias"
        etiqueta="Bahías"
        valor={ajustes.bahias}
        delPlan={delPlan.bahias}
      />
      <label className="flex flex-col gap-1 text-sm">
        <span>Mensajes de WhatsApp al mes</span>
        <Input
          name="whatsappMes"
          type="number"
          min={0}
          max={1_000_000}
          defaultValue={ajustes.whatsappMes ?? ''}
          placeholder={`Del plan: ${delPlan.whatsappMes}`}
        />
      </label>
      {funcionPlan.options.map((funcion) => (
        <label key={funcion} className="flex flex-col gap-1 text-sm">
          {FUNCIONES[funcion]}
          <select
            name={funcion}
            defaultValue={valorFuncion(ajustes.funciones?.[funcion])}
            className={CLASE_SELECT}
          >
            <option value="">Según el plan ({incluye(delPlan, funcion) ? 'sí' : 'no'})</option>
            <option value="si">Incluida</option>
            <option value="no">No incluida</option>
          </select>
        </label>
      ))}
      <p className="text-sm text-muted-foreground sm:col-span-2">
        Lo que dejes vacío o según el plan se hereda del plan del taller.
      </p>
    </>
  );
}

const incluye = (limites: LimitesPlan, funcion: LimitesPlan['funciones'][number]) =>
  limites.funciones.includes(funcion);

function valorFuncion(ajuste: boolean | undefined): string {
  if (ajuste === undefined) return '';
  return ajuste ? 'si' : 'no';
}
