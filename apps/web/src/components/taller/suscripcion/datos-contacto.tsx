import {
  buscarMunicipio,
  type Departamento,
  DEPARTAMENTOS,
  mensajeMunicipio,
  MUNICIPIOS,
} from '@tallerlab/contracts';
import { useEffect, useId, useRef, useState } from 'react';

const ENTRADA = 'h-9 w-full rounded-md border bg-transparent px-3';

/** PagoSim usa estos datos para validar el pago con tarjeta. */
export function DatosContacto() {
  return (
    <>
      <label className="grid gap-1 text-sm">
        Dirección
        <input
          required
          name="direccion"
          autoComplete="street-address"
          minLength={5}
          maxLength={120}
          placeholder="Calle 10 # 5-20"
          className={ENTRADA}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <DepartamentoYCiudad />
        <label className="grid gap-1 text-sm">
          Celular
          <input
            required
            name="celular"
            type="tel"
            autoComplete="tel-national"
            pattern="\s*3(\s*\d){9}\s*"
            title="10 números, empezando por 3"
            maxLength={20}
            placeholder="300 123 4567"
            className={ENTRADA}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Teléfono fijo (opcional)
          <input
            name="telefono"
            type="tel"
            autoComplete="off"
            pattern="\s*(\d\s*){7,10}"
            title="Entre 7 y 10 números"
            maxLength={20}
            className={ENTRADA}
          />
        </label>
      </div>
    </>
  );
}

/** Departamento y ciudad de la lista. Al cambiar de departamento no queda una ciudad de otro. */
function useMunicipio() {
  const campo = useRef<HTMLInputElement>(null);
  const [departamento, setDepartamento] = useState<Departamento | ''>('');
  const [ciudad, setCiudad] = useState('');

  // El navegador muestra el motivo en el campo y no deja enviar el pago.
  useEffect(() => {
    const falta = departamento && ciudad.trim() && !buscarMunicipio(departamento, ciudad);
    campo.current?.setCustomValidity(falta ? mensajeMunicipio(departamento, ciudad) : '');
  }, [departamento, ciudad]);

  function elegirDepartamento(nuevo: Departamento) {
    const unico = MUNICIPIOS[nuevo].length === 1 ? MUNICIPIOS[nuevo][0] : undefined;
    setDepartamento(nuevo);
    setCiudad(unico ?? buscarMunicipio(nuevo, ciudad) ?? '');
  }

  function corregirCiudad() {
    if (departamento) setCiudad(buscarMunicipio(departamento, ciudad) ?? ciudad);
  }

  return { campo, departamento, ciudad, setCiudad, elegirDepartamento, corregirCiudad };
}

function DepartamentoYCiudad() {
  const lista = useId();
  const { campo, departamento, ciudad, setCiudad, elegirDepartamento, corregirCiudad } =
    useMunicipio();

  return (
    <>
      <label className="grid gap-1 text-sm">
        Departamento
        <select
          required
          name="departamento"
          autoComplete="address-level1"
          value={departamento}
          onChange={(e) => elegirDepartamento(e.target.value as Departamento)}
          className="h-9 w-full rounded-md border bg-background px-3"
        >
          <option value="" disabled>
            Escoge uno
          </option>
          {DEPARTAMENTOS.map((nombre) => (
            <option key={nombre}>{nombre}</option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        Ciudad
        <input
          ref={campo}
          required
          name="ciudad"
          list={lista}
          autoComplete="address-level2"
          maxLength={60}
          placeholder={departamento ? 'Escribe y escoge' : 'Escoge primero el departamento'}
          value={ciudad}
          onChange={(e) => setCiudad(e.target.value)}
          onBlur={corregirCiudad}
          className={ENTRADA}
        />
      </label>
      <datalist id={lista}>
        {(departamento ? MUNICIPIOS[departamento] : []).map((nombre) => (
          <option key={nombre} value={nombre} />
        ))}
      </datalist>
    </>
  );
}
