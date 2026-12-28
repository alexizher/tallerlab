import { Compras } from './application/compras.js';
import { COMPRAS } from './domain/compras.js';
import { ComprasController } from './http/compras.controller.js';
import { PrismaCompras } from './infrastructure/prisma-compras.js';
import { Module } from '@nestjs/common';
import { INVENTARIO } from './domain/puertos.js';
import { InventarioController } from './http/inventario.controller.js';
import { PrismaInventario } from './infrastructure/prisma-inventario.js';

@Module({
  controllers: [InventarioController, ComprasController],
  providers: [
    Compras,
    { provide: COMPRAS, useClass: PrismaCompras },
    { provide: INVENTARIO, useClass: PrismaInventario },
  ],
})
export class InventarioModule {}
