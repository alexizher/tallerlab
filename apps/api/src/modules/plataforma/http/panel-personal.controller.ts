import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  type CambiarActivo,
  cambiarActivo,
  type CambiarRol as CambiarRolDto,
  cambiarRol,
  motivoPanel,
  type NuevoPersonal,
  nuevoPersonal,
  type Personal,
} from '@tallerlab/contracts';
import type { z } from 'zod';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import { Publico } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import {
  CambiarRol,
  EnviarEnlaceClave,
  errorCambiarActivo,
  errorCambiarRol,
  errorCrearPersonal,
  errorEnviarEnlace,
  GestionarPersonal,
} from '../../identidad/index.js';
import { AdministradorPlataforma, PanelPlataformaGuard } from './panel-plataforma.guard.js';
import { SoporteTaller } from './soporte-taller.js';

type ConMotivo = z.infer<typeof motivoPanel>;

const actorDe = (id: string, tallerId: string): UsuarioAutenticado => ({
  id,
  rol: 'SUPERADMIN',
  tallerId,
});

/** El personal de un taller desde su ficha, con las reglas y el cupo del taller. */
@Controller('plataforma/admin/talleres/:id/usuarios')
@Publico()
@UseGuards(PanelPlataformaGuard)
export class PanelPersonalController {
  constructor(
    private readonly personal: GestionarPersonal,
    private readonly roles: CambiarRol,
    private readonly enlaces: EnviarEnlaceClave,
    private readonly soporte: SoporteTaller,
  ) {}

  @Get('personal')
  @Header('Cache-Control', 'no-store')
  listar(@Param('id', ParseUUIDPipe) id: string): Promise<Personal[]> {
    return this.soporte.en(id, () => this.personal.listar(id));
  }

  @Post('personal')
  crear(
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(motivoPanel)) { motivo }: ConMotivo,
    @Body(new ZodValidationPipe(nuevoPersonal)) datos: NuevoPersonal,
    @AdministradorPlataforma() operador: string,
  ): Promise<{ id: string }> {
    return this.soporte.en(id, async () => {
      const resultado = await this.personal.crear(actorDe(operador, id), datos);
      if (!resultado.ok) throw errorCrearPersonal(resultado.error);
      await this.soporte.registrar(id, operador, 'CAMBIAR_PERSONAL', {
        motivo,
        persona: resultado.value.id,
        antes: null,
        despues: { rol: datos.rol },
      });
      return resultado.value;
    });
  }

  @Patch(':usuarioId/activo')
  @HttpCode(204)
  cambiarActivo(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('usuarioId', ParseUUIDPipe) usuarioId: string,
    @Query(new ZodValidationPipe(motivoPanel)) { motivo }: ConMotivo,
    @Body(new ZodValidationPipe(cambiarActivo)) { activo }: CambiarActivo,
    @AdministradorPlataforma() operador: string,
  ): Promise<void> {
    return this.soporte.en(id, async () => {
      const antes = await this.persona(id, usuarioId);
      const resultado = await this.personal.cambiarActivo(actorDe(operador, id), usuarioId, activo);
      if (!resultado.ok) throw errorCambiarActivo(resultado.error);
      await this.soporte.registrar(id, operador, 'CAMBIAR_PERSONAL', {
        motivo,
        persona: usuarioId,
        antes: { acceso: antes?.activo },
        despues: { acceso: activo },
      });
    });
  }

  @Patch(':usuarioId/rol')
  @HttpCode(204)
  cambiarRol(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('usuarioId', ParseUUIDPipe) usuarioId: string,
    @Query(new ZodValidationPipe(motivoPanel)) { motivo }: ConMotivo,
    @Body(new ZodValidationPipe(cambiarRol)) { rol }: CambiarRolDto,
    @AdministradorPlataforma() operador: string,
    @Ip() ip: string,
  ): Promise<void> {
    return this.soporte.en(id, async () => {
      const antes = await this.persona(id, usuarioId);
      const resultado = await this.roles.ejecutar({
        actor: actorDe(operador, id),
        usuarioId,
        rol,
        ip,
      });
      if (!resultado.ok) throw errorCambiarRol(resultado.error);
      await this.soporte.registrar(id, operador, 'CAMBIAR_PERSONAL', {
        motivo,
        persona: usuarioId,
        antes: { rol: antes?.rol },
        despues: { rol },
      });
    });
  }

  @Post(':usuarioId/enlace-clave')
  @HttpCode(202)
  enviarEnlace(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('usuarioId', ParseUUIDPipe) usuarioId: string,
    @Query(new ZodValidationPipe(motivoPanel)) { motivo }: ConMotivo,
    @AdministradorPlataforma() operador: string,
  ): Promise<void> {
    return this.soporte.en(id, async () => {
      const envio = await this.enlaces.ejecutar(usuarioId, id);
      if (!envio.ok) throw errorEnviarEnlace(envio.error);
      await this.soporte.registrar(id, operador, 'REENVIAR_INVITACION', {
        motivo,
        destinatario: usuarioId,
      });
    });
  }

  private async persona(tallerId: string, usuarioId: string): Promise<Personal | undefined> {
    return (await this.personal.listar(tallerId)).find((p) => p.id === usuarioId);
  }
}
