import { Inject, Injectable } from '@nestjs/common';
import { atiende } from '@tallerlab/contracts';
import {
  type AltaInvitado as PuertoAltaInvitado,
  CIFRADOR,
  type Cifrador,
  type EntradaAltaInvitado,
  type ErrorAltaInvitado,
  type InvitadoRegistrado,
  REGISTRO_AUDITORIA,
  type RegistroAuditoria,
  RELOJ,
  type Reloj,
  Result,
  type UsuarioAutenticado,
  VEHICULOS_TALLER,
  type VehiculosTaller,
} from '../../../shared/domain/index.js';
import { type DatosMoto, validarDatosMoto } from '../domain/datos-moto.js';
import type { ClienteVista } from '../domain/cliente.js';
import { Placa } from '../domain/placa.js';
import {
  CLIENTE_REPOSITORIO,
  type ClienteRepositorio,
  MOTO_REPOSITORIO,
  type MotoRepositorio,
} from '../domain/puertos.js';
import { EnlaceMoto } from './enlace-moto.js';
import { RegistrarMoto } from './registrar-moto.js';

/**
 * Deja listos al cliente y a su moto para una reserva sin cuenta. Es el mismo alta que hace
 * recepción en el mostrador: un usuario sin contraseña con su ficha en el taller. Quien ya
 * existe con ese correo se reutiliza, así que quien se registre después entra por correo
 * a la misma ficha y a la misma moto, sin duplicados.
 */
@Injectable()
export class AltaInvitado implements PuertoAltaInvitado {
  constructor(
    @Inject(CLIENTE_REPOSITORIO) private readonly clientes: ClienteRepositorio,
    @Inject(MOTO_REPOSITORIO) private readonly motos: MotoRepositorio,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
    @Inject(VEHICULOS_TALLER) private readonly vehiculos: VehiculosTaller,
    private readonly registrarMoto: RegistrarMoto,
    private readonly enlaces: EnlaceMoto,
  ) {}

  async ejecutar(
    entrada: EntradaAltaInvitado,
  ): Promise<Result<InvitadoRegistrado, ErrorAltaInvitado>> {
    // Todo se valida antes de crear algo: un dato malo no deja fichas a medias.
    const placa = Placa.crear(entrada.placa);
    if (!placa.ok) return placa;
    const datosMoto = datosDe(entrada);
    const datos = validarDatosMoto(datosMoto, this.reloj.ahora(), placa.value.tipo);
    if (!datos.ok) return datos;

    const email = entrada.email.trim().toLowerCase();
    const previo = await this.clienteDelCorreo(email);
    if (!previo.ok) return previo;
    const existente = await this.motos.buscarPorPlaca(placa.value.valor);
    // Una placa ajena no se toca ni se confirma a quién pertenece.
    if (existente && existente.clienteId !== previo.value?.id)
      return Result.fail('PLACA_DUPLICADA');
    if (!existente && !atiende(await this.vehiculos.atendidos(), placa.value.tipo)) {
      return Result.fail('TIPO_NO_ATENDIDO');
    }

    const cliente = previo.value ?? (await this.crearCliente(entrada, email));
    const actor: UsuarioAutenticado = {
      id: cliente.usuarioId,
      rol: 'CLIENTE',
      tallerId: entrada.tallerId,
    };
    if (existente) return this.listo(actor, existente.id, false);
    const moto = await this.registrarMoto.ejecutar({
      actor,
      placa: placa.value.valor,
      datos: datosMoto,
    });
    if (!moto.ok) return moto;
    return this.listo(actor, moto.value.id, true);
  }

  /**
   * Un enlace nuevo de la moto, que llega al correo del dueño. La base solo guarda el hash:
   * si la moto ya tenía enlace, este lo reemplaza y el anterior deja de servir.
   */
  private async listo(
    actor: UsuarioAutenticado,
    motoId: string,
    motoNueva: boolean,
  ): Promise<Result<InvitadoRegistrado, ErrorAltaInvitado>> {
    const token = await this.enlaces.generar(actor, motoId);
    // Quien acaba de crear o reconocer la moto es su dueño: no puede faltarle acceso.
    if (!token.ok) throw new Error(`La moto ${motoId} no dio su enlace: ${token.error}`);
    return Result.ok({ actor, motoId, motoNueva, token: token.value });
  }

  /** La ficha que ya tiene ese correo en el taller, o null si hay que crearla. */
  private async clienteDelCorreo(
    email: string,
  ): Promise<Result<ClienteVista | null, 'CORREO_NO_DISPONIBLE'>> {
    const idCliente = await this.clientes.idConEmail(email);
    if (idCliente && idCliente !== 'OTRO_USUARIO') {
      return Result.ok(await this.clientes.buscarPorId(idCliente));
    }
    // Personal o soporte del taller: su correo no sirve para reservar sin entrar.
    if (await this.clientes.existeEmail(email)) return Result.fail('CORREO_NO_DISPONIBLE');
    return Result.ok(null);
  }

  private async crearCliente(entrada: EntradaAltaInvitado, email: string): Promise<ClienteVista> {
    const cliente = await this.clientes.crearConUsuario({
      email,
      nombre: entrada.nombre.trim(),
      ...(await this.contacto(entrada.telefono)),
      documentoCifrado: null,
      aceptaTratamientoEn: this.reloj.ahora(),
    });
    await this.auditoria.registrar({
      usuarioId: cliente.usuarioId,
      accion: 'CLIENTE_CREADO_INVITADO',
      entidad: 'cliente',
      entidadId: cliente.id,
      datos: { aceptaTratamientoDatos: true, origen: 'INVITADO' },
    });
    return cliente;
  }

  /**
   * El celular es opcional. Si ya es de otro cliente no se guarda ni se avisa: avisar
   * sería revelar de quién es.
   */
  private async contacto(telefono: string | undefined): Promise<{
    telefonoCifrado: string | null;
    telefonoBusqueda: string | null;
  }> {
    const sinCelular = { telefonoCifrado: null, telefonoBusqueda: null };
    if (!telefono) return sinCelular;
    const huella = this.cifrador.huellaTelefono(telefono);
    if (await this.clientes.existeTelefono(huella)) return sinCelular;
    return { telefonoCifrado: this.cifrador.cifrar(telefono), telefonoBusqueda: huella };
  }
}

const datosDe = (e: EntradaAltaInvitado): DatosMoto => ({
  marca: e.marca,
  modelo: e.modelo,
  anio: e.anio,
  motor: e.motor,
  cilindraje: e.cilindraje,
  kmActual: e.kmActual,
});
