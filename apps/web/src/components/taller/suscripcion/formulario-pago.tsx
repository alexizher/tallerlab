import { Button } from '@/components/ui/button';
import { fechaLarga, pesos, type Configuracion } from './esquemas';

const ENTRADA = 'h-9 rounded-md border bg-transparent px-3';

type Props = {
  config: Configuracion;
  ocupado: boolean;
  onEnviar: (evento: React.FormEvent<HTMLFormElement>) => void;
};

function DatosPersonales() {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Nombre
          <input
            required
            name="nombre"
            autoComplete="given-name"
            maxLength={100}
            className={ENTRADA}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Apellido
          <input
            required
            name="apellido"
            autoComplete="family-name"
            maxLength={100}
            className={ENTRADA}
          />
        </label>
      </div>
      <label className="grid gap-1 text-sm">
        Correo
        <input
          required
          name="email"
          type="email"
          data-pagosim="card[email]"
          autoComplete="email"
          maxLength={254}
          className={ENTRADA}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1 text-sm">
          Tipo de documento
          <select
            required
            name="tipoDocumento"
            className="h-9 rounded-md border bg-background px-3"
          >
            <option value="CC">Cédula de ciudadanía</option>
            <option value="CE">Cédula de extranjería</option>
            <option value="NIT">NIT</option>
            <option value="PP">Pasaporte</option>
            <option value="TI">Tarjeta de identidad</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Número de documento
          <input required name="documento" autoComplete="off" maxLength={20} className={ENTRADA} />
        </label>
      </div>
    </>
  );
}

function DatosTarjeta() {
  return (
    <fieldset className="grid gap-4 rounded-lg border p-4">
      <legend className="px-1 text-sm font-semibold">Datos de tarjeta, cifrados por PagoSim</legend>
      <label className="grid gap-1 text-sm">
        Titular
        <input required data-pagosim="card[name]" autoComplete="cc-name" className={ENTRADA} />
      </label>
      <label className="grid gap-1 text-sm">
        Número
        <input
          required
          data-pagosim="card[number]"
          inputMode="numeric"
          autoComplete="cc-number"
          className={ENTRADA}
        />
      </label>
      <div className="grid grid-cols-3 gap-3">
        <label className="grid gap-1 text-sm">
          Mes
          <input
            required
            data-pagosim="card[exp_month]"
            inputMode="numeric"
            autoComplete="cc-exp-month"
            placeholder="MM"
            className={ENTRADA}
          />
        </label>
        <label className="grid gap-1 text-sm">
          Año
          <input
            required
            data-pagosim="card[exp_year]"
            inputMode="numeric"
            autoComplete="cc-exp-year"
            placeholder="AAAA"
            className={ENTRADA}
          />
        </label>
        <label className="grid gap-1 text-sm">
          CVC
          <input
            required
            data-pagosim="card[cvc]"
            inputMode="numeric"
            autoComplete="cc-csc"
            className={ENTRADA}
          />
        </label>
      </div>
    </fieldset>
  );
}

export function FormularioPago({ config, ocupado, onEnviar }: Props) {
  return (
    <form className="grid gap-4" onSubmit={onEnviar}>
      <DatosPersonales />
      {config.proveedor === 'pagosim' ? (
        <DatosTarjeta />
      ) : (
        <p className="rounded-lg bg-muted p-3 text-sm">
          Modo de simulación local: no ingreses datos reales de tarjeta.
        </p>
      )}
      <p className="rounded-lg bg-muted p-3 text-sm">
        Se cobrará hoy <strong>{pesos(config.valorCop)}</strong>. La cobertura pagada irá del{' '}
        {fechaLarga(config.periodoInicioSiguiente)} al {fechaLarga(config.periodoFinSiguiente)}.
      </p>
      <label className="flex items-start gap-2 text-sm">
        <input required type="checkbox" name="aceptaRenovacion" className="mt-1" />
        <span>
          Autorizo el cobro de hoy por {pesos(config.valorCop)} y los cobros automáticos mensuales
          por ese mismo valor. El próximo cobro está previsto para{' '}
          {fechaLarga(config.proximoCobroSiPagaHoy)}. Puedo cancelar la renovación desde esta
          pantalla; la cobertura ya pagada se conserva.
        </span>
      </label>
      <Button type="submit" disabled={ocupado}>
        {ocupado ? 'Procesando pago…' : 'Pagar y activar'}
      </Button>
    </form>
  );
}
