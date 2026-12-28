import type { AccionOrden } from '@tallerlab/contracts';
import { Result } from '../../../shared/domain/index.js';

export type NombreEstado =
  | 'RESERVADA'
  | 'RECIBIDA'
  | 'EN_DIAGNOSTICO'
  | 'EN_REPARACION'
  | 'ESPERANDO_APROBACION'
  | 'ESPERANDO_REPUESTO'
  | 'CONTROL_CALIDAD'
  | 'LISTA_PARA_ENTREGA'
  | 'PAGADA'
  | 'ENTREGADA'
  | 'CANCELADA';

export type TransicionInvalida = 'TRANSICION_INVALIDA';
type Siguiente = Result<EstadoOrden, TransicionInvalida>;

const invalida = (): Siguiente => Result.fail('TRANSICION_INVALIDA');
const a = (estado: EstadoOrden): Siguiente => Result.ok(estado);

/**
 * Patrón State: cada estado define qué puede pasar desde él.
 * Por defecto toda transición es inválida; cada estado habilita las suyas.
 */
export abstract class EstadoOrden {
  abstract readonly nombre: NombreEstado;

  recibir(): Siguiente {
    return invalida();
  }
  diagnosticar(): Siguiente {
    return invalida();
  }
  iniciarReparacion(): Siguiente {
    return invalida();
  }
  proponerRepuesto(): Siguiente {
    return invalida();
  }
  /** Tras aprobar o rechazar repuestos: si falta algo en inventario, a esperarlo. */
  resolverAprobacion(_hayStock: boolean): Siguiente {
    return invalida();
  }
  enviarAControl(): Siguiente {
    return invalida();
  }
  devolverAReparacion(): Siguiente {
    return invalida();
  }
  finalizar(): Siguiente {
    return invalida();
  }
  registrarPago(): Siguiente {
    return invalida();
  }
  entregar(): Siguiente {
    return invalida();
  }
  cancelar(): Siguiente {
    return invalida();
  }

  /** Si el mecánico puede pedir un repuesto adicional desde aquí. */
  puedeProponer(): boolean {
    return this.nombre === 'ESPERANDO_APROBACION' || this.proponerRepuesto().ok;
  }

  /** Acciones manuales que este estado permite, para mostrar los botones correctos. */
  acciones(): AccionOrden[] {
    const prueba: [AccionOrden, () => Siguiente][] = [
      ['DIAGNOSTICAR', () => this.diagnosticar()],
      ['INICIAR_REPARACION', () => this.iniciarReparacion()],
      ['ENVIAR_A_CONTROL', () => this.enviarAControl()],
      ['DEVOLVER_A_REPARACION', () => this.devolverAReparacion()],
      ['FINALIZAR', () => this.finalizar()],
      ['CANCELAR', () => this.cancelar()],
    ];
    return prueba.filter(([, t]) => t().ok).map(([accion]) => accion);
  }
}

class Reservada extends EstadoOrden {
  readonly nombre = 'RESERVADA';
  override recibir() {
    return a(new Recibida());
  }
  override cancelar() {
    return a(new Cancelada());
  }
}

class Recibida extends EstadoOrden {
  readonly nombre = 'RECIBIDA';
  override diagnosticar() {
    return a(new EnDiagnostico());
  }
  override cancelar() {
    return a(new Cancelada());
  }
}

class EnDiagnostico extends EstadoOrden {
  readonly nombre = 'EN_DIAGNOSTICO';
  override iniciarReparacion() {
    return a(new EnReparacion());
  }
  override proponerRepuesto() {
    return a(new EsperandoAprobacion());
  }
  override cancelar() {
    return a(new Cancelada());
  }
}

class EnReparacion extends EstadoOrden {
  readonly nombre = 'EN_REPARACION';
  override proponerRepuesto() {
    return a(new EsperandoAprobacion());
  }
  override enviarAControl() {
    return a(new ControlCalidad());
  }
}

class EsperandoAprobacion extends EstadoOrden {
  readonly nombre = 'ESPERANDO_APROBACION';
  override resolverAprobacion(hayStock: boolean) {
    return a(hayStock ? new EnReparacion() : new EsperandoRepuesto());
  }
}

class EsperandoRepuesto extends EstadoOrden {
  readonly nombre = 'ESPERANDO_REPUESTO';
  override iniciarReparacion() {
    return a(new EnReparacion());
  }
}

class ControlCalidad extends EstadoOrden {
  readonly nombre = 'CONTROL_CALIDAD';
  override devolverAReparacion() {
    return a(new EnReparacion());
  }
  override finalizar() {
    return a(new ListaParaEntrega());
  }
}

class ListaParaEntrega extends EstadoOrden {
  readonly nombre = 'LISTA_PARA_ENTREGA';
  override registrarPago() {
    return a(new Pagada());
  }
}

class Pagada extends EstadoOrden {
  readonly nombre = 'PAGADA';
  override entregar() {
    return a(new Entregada());
  }
}

class Entregada extends EstadoOrden {
  readonly nombre = 'ENTREGADA';
}

class Cancelada extends EstadoOrden {
  readonly nombre = 'CANCELADA';
}

const ESTADOS: Record<NombreEstado, () => EstadoOrden> = {
  RESERVADA: () => new Reservada(),
  RECIBIDA: () => new Recibida(),
  EN_DIAGNOSTICO: () => new EnDiagnostico(),
  EN_REPARACION: () => new EnReparacion(),
  ESPERANDO_APROBACION: () => new EsperandoAprobacion(),
  ESPERANDO_REPUESTO: () => new EsperandoRepuesto(),
  CONTROL_CALIDAD: () => new ControlCalidad(),
  LISTA_PARA_ENTREGA: () => new ListaParaEntrega(),
  PAGADA: () => new Pagada(),
  ENTREGADA: () => new Entregada(),
  CANCELADA: () => new Cancelada(),
};

export function estadoDesde(nombre: NombreEstado): EstadoOrden {
  return ESTADOS[nombre]();
}
