import { type ChangeEvent, useState } from 'react';
import {
  errorDeVencimiento,
  formatearNumero,
  formatearVencimiento,
  type Franquicia,
  franquiciaDe,
  leerVencimiento,
  posicionTrasDigitos,
} from '@/lib/tarjeta';
import { MarcaFranquicia } from './marca-franquicia';

const ENTRADA = 'h-9 w-full rounded-md border bg-transparent px-3';

/** Un solo campo MM/AA a la vista. PagoSim lee el mes y el año de los dos campos ocultos. */
function Vencimiento() {
  const [texto, setTexto] = useState('');
  const fecha = leerVencimiento(texto);

  function cambiar({ currentTarget: campo }: ChangeEvent<HTMLInputElement>) {
    const nuevo = formatearVencimiento(campo.value);
    campo.setCustomValidity(errorDeVencimiento(nuevo, new Date()));
    setTexto(nuevo);
  }

  return (
    <label className="grid gap-1 text-sm">
      Vencimiento
      <input
        required
        value={texto}
        onChange={cambiar}
        inputMode="numeric"
        autoComplete="cc-exp"
        placeholder="MM/AA"
        className={ENTRADA}
      />
      <input type="hidden" data-pagosim="card[exp_month]" value={fecha?.mes ?? ''} readOnly />
      <input type="hidden" data-pagosim="card[exp_year]" value={fecha?.anio ?? ''} readOnly />
    </label>
  );
}

export function DatosTarjeta() {
  const [franquicia, setFranquicia] = useState<Franquicia | null>(null);
  const digitosCvc = franquicia === 'amex' ? 4 : 3;

  // El número no pasa al estado de React: queda solo en el campo que lee PagoSim.
  function cambiarNumero({ currentTarget: campo }: ChangeEvent<HTMLInputElement>) {
    const cursor = campo.selectionStart ?? campo.value.length;
    const digitosAntes = campo.value.slice(0, cursor).replace(/\D/g, '').length;
    campo.value = formatearNumero(campo.value);
    const posicion = posicionTrasDigitos(campo.value, digitosAntes);
    campo.setSelectionRange(posicion, posicion);
    setFranquicia(franquiciaDe(campo.value));
  }

  return (
    <fieldset className="grid gap-4 rounded-lg border p-4">
      <legend className="px-1 text-sm font-semibold">Datos de tarjeta, cifrados por PagoSim</legend>
      <label className="grid gap-1 text-sm">
        Titular
        <input required data-pagosim="card[name]" autoComplete="cc-name" className={ENTRADA} />
      </label>
      <label className="grid gap-1 text-sm">
        Número de tarjeta
        <span className="relative">
          <input
            required
            data-pagosim="card[number]"
            onChange={cambiarNumero}
            inputMode="numeric"
            autoComplete="cc-number"
            placeholder="0000 0000 0000 0000"
            className={`${ENTRADA} pr-20`}
          />
          <MarcaFranquicia franquicia={franquicia} />
        </span>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Vencimiento />
        <label className="grid gap-1 text-sm">
          CVC
          <input
            required
            data-pagosim="card[cvc]"
            inputMode="numeric"
            autoComplete="cc-csc"
            maxLength={digitosCvc}
            pattern={`\\d{${digitosCvc}}`}
            title={`Los ${digitosCvc} números del código de seguridad`}
            className={ENTRADA}
          />
        </label>
      </div>
    </fieldset>
  );
}
