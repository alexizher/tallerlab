import {
  Body,
  ConflictException,
  Controller,
  Get,
  type HttpException,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  type AjusteInventario,
  ajusteInventario,
  type CrearProveedor,
  crearProveedor,
  correoProveedor,
  type CorreoProveedor,
  type CrearRepuesto,
  crearRepuesto,
  type EntradaCompra,
  entradaCompra,
  type ImportarInventario,
  importarInventario,
  type ResultadoImportacion,
  type MovimientoKardex,
  type Proveedor,
  type RepuestoInventario,
  type VidaRepuesto,
  vidaRepuesto,
} from '@tallerlab/contracts';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import { Roles, UsuarioActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { type ErrorInventario, INVENTARIO, type InventarioRepositorio } from '../domain/puertos.js';
import { RequiereFuncion } from '../../../shared/infrastructure/http/limites-plan.js';

const uuid = new ParseUUIDPipe();

const MENSAJES: Record<ErrorInventario, () => HttpException> = {
  NO_EXISTE: () => new NotFoundException('Ese repuesto no existe'),
  SKU_DUPLICADO: () => new ConflictException('Ya hay un repuesto con ese SKU'),
  STOCK_INSUFICIENTE: () => new ConflictException('El stock no puede quedar negativo'),
};

@Controller('inventario')
@RequiereFuncion('INVENTARIO')
export class InventarioController {
  constructor(@Inject(INVENTARIO) private readonly inventario: InventarioRepositorio) {}

  @Get('repuestos')
  @Roles('ADMIN', 'RECEPCION', 'MECANICO')
  async listar(
    @UsuarioActual() actor: UsuarioAutenticado,
    @Query('q') q?: string,
  ): Promise<RepuestoInventario[]> {
    const lista = await this.inventario.listar(q);
    // El mecánico consulta existencias; el costo de compra no es de su incumbencia.
    return actor.rol === 'MECANICO' ? lista.map((r) => ({ ...r, costoPromedio: null })) : lista;
  }

  @Post('repuestos')
  @Roles('ADMIN')
  async crear(
    @Body(new ZodValidationPipe(crearRepuesto)) dto: CrearRepuesto,
  ): Promise<RepuestoInventario> {
    const r = await this.inventario.crear(dto);
    if (!r.ok) throw MENSAJES[r.error]();
    return r.value;
  }

  @Patch('repuestos/:id/vida')
  @Roles('ADMIN')
  async cambiarVida(
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(vidaRepuesto)) dto: VidaRepuesto,
  ): Promise<RepuestoInventario> {
    const r = await this.inventario.cambiarVida(id, dto);
    if (!r) throw MENSAJES.NO_EXISTE();
    return r;
  }

  @Get('repuestos/:id/kardex')
  @Roles('ADMIN', 'RECEPCION')
  async kardex(@Param('id', uuid) id: string): Promise<MovimientoKardex[]> {
    const r = await this.inventario.kardex(id);
    if (!r.ok) throw MENSAJES[r.error]();
    return r.value;
  }

  @Post('repuestos/:id/entradas')
  @HttpCode(204)
  @Roles('ADMIN', 'RECEPCION')
  async entrada(
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(entradaCompra)) dto: EntradaCompra,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    const r = await this.inventario.entrada(usuario.id, id, dto);
    if (!r.ok) throw MENSAJES[r.error]();
  }

  @Post('repuestos/:id/ajustes')
  @HttpCode(204)
  @Roles('ADMIN')
  async ajuste(
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(ajusteInventario)) dto: AjusteInventario,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<void> {
    const r = await this.inventario.ajuste(usuario.id, id, dto);
    if (!r.ok) throw MENSAJES[r.error]();
  }

  @Post('importar')
  @HttpCode(200)
  @Roles('ADMIN')
  importar(
    @Body(new ZodValidationPipe(importarInventario)) dto: ImportarInventario,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<ResultadoImportacion> {
    return this.inventario.importar(usuario.id, dto.filas, dto.simular);
  }

  @Get('proveedores')
  @Roles('ADMIN', 'RECEPCION')
  proveedores(): Promise<Proveedor[]> {
    return this.inventario.proveedores();
  }

  @Patch('proveedores/:id/correo')
  @HttpCode(204)
  @Roles('ADMIN', 'RECEPCION')
  async cambiarCorreo(
    @Param('id', uuid) id: string,
    @Body(new ZodValidationPipe(correoProveedor)) datos: CorreoProveedor,
  ): Promise<void> {
    if (!(await this.inventario.cambiarCorreoProveedor(id, datos.correo))) {
      throw new NotFoundException('Ese proveedor no existe');
    }
  }

  @Post('proveedores')
  @Roles('ADMIN', 'RECEPCION')
  crearProveedor(
    @Body(new ZodValidationPipe(crearProveedor)) dto: CrearProveedor,
  ): Promise<Proveedor> {
    return this.inventario.crearProveedor(dto);
  }
}
