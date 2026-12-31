import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Logger,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type AltaUsuarioPanel,
  type CambiarActivo,
  cambiarActivo,
  type DefinirClave as DefinirClaveDto,
  definirClave,
  type NuevoUsuarioPanel,
  nuevoUsuarioPanel,
  type UsuariosPanel,
} from '@tallerlab/contracts';
import type { Request } from 'express';
import { REGISTRO_AUDITORIA, type RegistroAuditoria } from '../../../shared/domain/auditoria.js';
import { RELOJ, type Reloj } from '../../../shared/domain/reloj.js';
import { Publico } from '../../../shared/infrastructure/auth/decoradores.js';
import { limiteAuthPorMinuto } from '../../../shared/infrastructure/http/limite-auth.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { DefinirClave, EnviarEnlaceClave } from '../../identidad/index.js';
import { PREFIJO_PLATAFORMA } from '../domain/intervenciones.js';
import {
  type ErrorAccesoPanel,
  USUARIOS_PANEL_PLATAFORMA,
  type UsuariosPanelPlataforma,
} from '../domain/usuarios-panel.js';
import { AdministradorPlataforma, PanelPlataformaGuard } from './panel-plataforma.guard.js';

const NO_EXISTE = 'Esa persona no tiene cuenta en el panel.';

/** Quién entra al panel de plataforma. */
@Controller('plataforma/admin/usuarios')
@Publico()
@UseGuards(PanelPlataformaGuard)
export class PanelUsuariosController {
  private readonly logger = new Logger(PanelUsuariosController.name);

  constructor(
    @Inject(USUARIOS_PANEL_PLATAFORMA) private readonly usuarios: UsuariosPanelPlataforma,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(REGISTRO_AUDITORIA) private readonly auditoria: RegistroAuditoria,
    private readonly enlaces: EnviarEnlaceClave,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async listar(@AdministradorPlataforma() operador: string): Promise<UsuariosPanel> {
    return { usuarios: await this.usuarios.listar(operador) };
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  async crear(
    @Body(new ZodValidationPipe(nuevoUsuarioPanel)) datos: NuevoUsuarioPanel,
    @AdministradorPlataforma() operador: string,
  ): Promise<AltaUsuarioPanel> {
    const creado = await this.usuarios.crear(datos, operador);
    if (!creado.ok)
      throw new ConflictException('Ese correo ya tiene una cuenta en TallerLab. Usa otro.');
    const correoEnviado = await this.enlaces.paraPanel(creado.value).then(
      ({ ok }) => ok,
      (error: unknown) => {
        this.logger.error(`No salió el enlace del panel para ${creado.value}`, error);
        return false;
      },
    );
    return { ...(await this.listar(operador)), correoEnviado };
  }

  @Patch(':id/activo')
  @Header('Cache-Control', 'no-store')
  async cambiarActivo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(cambiarActivo)) { activo }: CambiarActivo,
    @AdministradorPlataforma() operador: string,
  ): Promise<UsuariosPanel> {
    const cambio = await this.usuarios.cambiarActivo(id, activo, operador, this.reloj.ahora());
    if (!cambio.ok) throw errorAcceso(cambio.error);
    return this.listar(operador);
  }

  @Post(':id/enlace-clave')
  @HttpCode(204)
  async enviarEnlace(
    @Param('id', ParseUUIDPipe) id: string,
    @AdministradorPlataforma() operador: string,
  ): Promise<void> {
    const envio = await this.enlaces.paraPanel(id);
    if (envio.ok) {
      await this.auditoria.registrar({
        usuarioId: operador,
        accion: `${PREFIJO_PLATAFORMA}ENVIAR_ENLACE_PANEL`,
        entidad: 'usuario',
        entidadId: id,
      });
      return;
    }
    if (envio.error === 'INACTIVO')
      throw new ConflictException('Primero devuélvele el acceso a esta persona.');
    throw new NotFoundException(NO_EXISTE);
  }
}

/** Quien recibió la invitación pone su contraseña con el enlace del correo. */
@Controller('plataforma/admin/clave')
@Publico()
export class ClavePanelController {
  constructor(private readonly clave: DefinirClave) {}

  @Post()
  @HttpCode(204)
  @Throttle({ default: { limit: () => limiteAuthPorMinuto(), ttl: 60_000 } })
  async definir(
    @Body(new ZodValidationPipe(definirClave)) dto: DefinirClaveDto,
    @Req() req: Request,
  ): Promise<void> {
    const resultado = await this.clave.ejecutar({
      ...dto,
      tallerId: null,
      ...(req.ip ? { ip: req.ip } : {}),
    });
    if (resultado.ok) return;
    const motivos = {
      ENLACE_INVALIDO: 'Ese enlace no sirve.',
      ENLACE_USADO: 'Ese enlace ya se usó.',
      ENLACE_VENCIDO: 'Ese enlace venció.',
    } as const;
    throw new BadRequestException(
      `${motivos[resultado.error]} Pide uno nuevo a quien administra el panel.`,
    );
  }
}

function errorAcceso(error: ErrorAccesoPanel) {
  switch (error) {
    case 'ES_USTED':
      return new ConflictException('No puedes cambiar tu propio acceso.');
    case 'ES_PRINCIPAL':
      return new ConflictException('La cuenta principal siempre conserva el acceso.');
    case 'NO_EXISTE':
      return new NotFoundException(NO_EXISTE);
  }
}
