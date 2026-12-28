import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import {
  type CambiarActivo,
  type CambiarRol as CambiarRolDto,
  cambiarActivo,
  cambiarRol,
  type NuevoPersonal,
  nuevoPersonal,
  type Personal,
} from '@tallerlab/contracts';
import type { Request } from 'express';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import { Roles, UsuarioActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { CambiarRol } from '../application/cambiar-rol.js';
import { EnviarEnlaceClave } from '../application/enlace-clave.js';
import { GestionarPersonal } from '../application/gestionar-personal.js';
import {
  errorCambiarActivo,
  errorCambiarRol,
  errorCrearPersonal,
  errorEnviarEnlace,
} from './errores-personal.js';

@Controller('usuarios')
export class UsuariosController {
  constructor(
    private readonly cambiar: CambiarRol,
    private readonly personal: GestionarPersonal,
    private readonly enlaces: EnviarEnlaceClave,
  ) {}

  @Get('personal')
  @Roles('ADMIN')
  listarPersonal(@UsuarioActual() actor: UsuarioAutenticado): Promise<Personal[]> {
    return this.personal.listar(actor.tallerId);
  }

  @Post('personal')
  @Roles('ADMIN')
  async crearPersonal(
    @Body(new ZodValidationPipe(nuevoPersonal)) dto: NuevoPersonal,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<{ id: string }> {
    const resultado = await this.personal.crear(actor, dto);
    if (resultado.ok) return resultado.value;
    throw errorCrearPersonal(resultado.error);
  }

  @Patch(':id/activo')
  @HttpCode(204)
  @Roles('ADMIN')
  async cambiarActivo(
    @Param('id', new ParseUUIDPipe()) usuarioId: string,
    @Body(new ZodValidationPipe(cambiarActivo)) dto: CambiarActivo,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.personal.cambiarActivo(actor, usuarioId, dto.activo);
    if (!resultado.ok) throw errorCambiarActivo(resultado.error);
  }

  /** Vuelve a mandar el enlace para poner la contraseña (también sirve si la olvidó). */
  @Post(':id/enlace-clave')
  @HttpCode(202)
  @Roles('ADMIN')
  async enviarEnlace(
    @Param('id', new ParseUUIDPipe()) usuarioId: string,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.enlaces.ejecutar(usuarioId, actor.tallerId);
    if (!resultado.ok) throw errorEnviarEnlace(resultado.error);
  }

  @Patch(':id/rol')
  @HttpCode(204)
  @Roles('ADMIN')
  async cambiarRol(
    @Param('id', new ParseUUIDPipe()) usuarioId: string,
    @Body(new ZodValidationPipe(cambiarRol)) dto: CambiarRolDto,
    @UsuarioActual() actor: UsuarioAutenticado,
    @Req() req: Request,
  ): Promise<void> {
    const resultado = await this.cambiar.ejecutar({
      actor,
      usuarioId,
      rol: dto.rol,
      ...(req.ip ? { ip: req.ip } : {}),
    });
    if (!resultado.ok) throw errorCambiarRol(resultado.error);
  }
}
