import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthGuard } from './auth.guard.js';
import { SoloLecturaGuard } from '../taller/solo-lectura.guard.js';
import { TokenAcceso } from './token-acceso.js';

@Global()
@Module({
  providers: [
    TokenAcceso,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: SoloLecturaGuard },
  ],
  exports: [TokenAcceso],
})
export class AuthModule {}
