export interface AvisosVista {
  readonly push: boolean;
  readonly correo: boolean;
  readonly whatsapp: boolean;
}

export interface ClienteVista {
  readonly id: string;
  readonly usuarioId: string;
  readonly email: string | null;
  readonly nombre: string;
  readonly telefonoCifrado: string | null;
  readonly documentoCifrado: string | null;
  readonly aceptaTratamientoEn: Date;
  readonly avisos: AvisosVista;
  readonly borradoSolicitadoEn: Date | null;
}
