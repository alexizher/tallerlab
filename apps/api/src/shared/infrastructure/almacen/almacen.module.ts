import { Global, Module } from '@nestjs/common';
import { ALMACEN, CIFRADOR, ENVIADOR_CORREO, PROCESADOR_IMAGENES } from '../../domain/index.js';
import { CorreoHttp } from '../correo.js';
import { CifradorAesGcm } from '../cifrador-aes-gcm.js';
import { SharpProcesador } from '../imagenes.js';
import { S3Almacen } from './s3-almacen.js';

@Global()
@Module({
  providers: [
    { provide: ALMACEN, useClass: S3Almacen },
    { provide: PROCESADOR_IMAGENES, useClass: SharpProcesador },
    { provide: CIFRADOR, useClass: CifradorAesGcm },
    { provide: ENVIADOR_CORREO, useClass: CorreoHttp },
  ],
  exports: [ALMACEN, PROCESADOR_IMAGENES, CIFRADOR, ENVIADOR_CORREO],
})
export class AlmacenModule {}
