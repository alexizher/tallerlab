import { randomUUID } from 'node:crypto';
import {
  ErrorPasarela,
  type PasarelaPago,
  type ResultadoPasarela,
  type SolicitudCobro,
} from '../domain/pasarela-pago.js';

const TARJETA_PRUEBA = { marca: 'Visa', ultimosCuatro: '4242' } as const;

export class PasarelaApagada implements PasarelaPago {
  constructor(private readonly produccion: boolean) {}

  async crearCliente() {
    await this.permitirSimulacion();
    return { clienteId: `prueba-${randomUUID()}`, ...TARJETA_PRUEBA };
  }

  async agregarTarjeta() {
    await this.permitirSimulacion();
    return TARJETA_PRUEBA;
  }

  async cobrar({ bill, valorCop }: SolicitudCobro): Promise<ResultadoPasarela> {
    return this.consultar(`prueba-${valorCop}-${bill}`);
  }

  async consultar(refPagoSim: string): Promise<ResultadoPasarela> {
    await this.permitirSimulacion();
    const referencia = /^prueba-(\d+)-(.+)$/.exec(refPagoSim);
    return {
      estado: referencia ? 'APROBADO' : 'DESCONOCIDO',
      refPagoSim: referencia ? refPagoSim : null,
      transaccionId: referencia ? refPagoSim : null,
      bill: referencia?.[2] ?? null,
      monto: referencia?.[1] ?? null,
      moneda: referencia ? 'COP' : null,
      prueba: true,
    };
  }

  private permitirSimulacion(): Promise<void> {
    return this.produccion
      ? Promise.reject(new ErrorPasarela('La pasarela de pago está deshabilitada', true))
      : Promise.resolve();
  }
}
