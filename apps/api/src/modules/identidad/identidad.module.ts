import { SESION_CLIENTE } from '../../shared/domain/sesion-cliente.js';
import { ValidarSesionCookie } from './application/validar-sesion-cookie.js';
import { Module } from '@nestjs/common';
import { TokenAcceso } from '../../shared/infrastructure/auth/token-acceso.js';
import { CambiarRol } from './application/cambiar-rol.js';
import { CerrarSesion } from './application/cerrar-sesion.js';
import { DefinirClave, EnviarEnlaceClave } from './application/enlace-clave.js';
import { GestionarPersonal } from './application/gestionar-personal.js';
import { CrearAdminInicial } from './application/crear-admin-inicial.js';
import { EmisorSesion } from './application/emisor-sesion.js';
import { IniciarSesionPersonal } from './application/iniciar-sesion-personal.js';
import { RegistrarCliente } from './application/registrar-cliente.js';
import { RenovarSesion } from './application/renovar-sesion.js';
import { SolicitarOtp } from './application/solicitar-otp.js';
import { VerificarEnlace } from './application/verificar-enlace.js';
import { VerificarOtp } from './application/verificar-otp.js';
import {
  CODIGO_OTP_REPOSITORIO,
  DIRECCIONES_APP,
  ENLACE_CLAVE_REPOSITORIO,
  EMISOR_TOKEN_ACCESO,
  HASHER_CONTRASENA,
  NOMBRE_TALLER,
  REFRESH_TOKEN_REPOSITORIO,
  REGISTRO_AUDITORIA,
  SECRETOS,
  USUARIO_REPOSITORIO,
} from './domain/puertos.js';
import { AuthController } from './http/auth.controller.js';
import { UsuariosController } from './http/usuarios.controller.js';
import { AdminInicialBootstrap } from './infrastructure/admin-inicial.bootstrap.js';
import { DireccionesAppEnv } from './infrastructure/direcciones-app.js';
import { Argon2Hasher } from './infrastructure/argon2-hasher.js';
import { PrismaNombreTaller } from './infrastructure/prisma-nombre-taller.js';
import { PrismaEnlaceClaveRepositorio } from './infrastructure/prisma-enlace-clave.repositorio.js';
import { PrismaCodigoOtpRepositorio } from './infrastructure/prisma-codigo-otp.repositorio.js';
import { PrismaRefreshTokenRepositorio } from './infrastructure/prisma-refresh-token.repositorio.js';
import { PrismaRegistroAuditoria } from '../../shared/infrastructure/prisma-registro-auditoria.js';
import { PrismaUsuarioRepositorio } from './infrastructure/prisma-usuario.repositorio.js';
import { SecretosCrypto } from './infrastructure/secretos-crypto.js';
import { RolEnTaller } from './application/rol-en-taller.js';

@Module({
  controllers: [AuthController, UsuariosController],
  providers: [
    { provide: USUARIO_REPOSITORIO, useClass: PrismaUsuarioRepositorio },
    { provide: CODIGO_OTP_REPOSITORIO, useClass: PrismaCodigoOtpRepositorio },
    { provide: ENLACE_CLAVE_REPOSITORIO, useClass: PrismaEnlaceClaveRepositorio },
    { provide: REFRESH_TOKEN_REPOSITORIO, useClass: PrismaRefreshTokenRepositorio },
    { provide: REGISTRO_AUDITORIA, useClass: PrismaRegistroAuditoria },
    { provide: HASHER_CONTRASENA, useClass: Argon2Hasher },
    { provide: SECRETOS, useClass: SecretosCrypto },
    { provide: NOMBRE_TALLER, useClass: PrismaNombreTaller },
    { provide: DIRECCIONES_APP, useClass: DireccionesAppEnv },
    { provide: EMISOR_TOKEN_ACCESO, useExisting: TokenAcceso },
    EmisorSesion,
    ValidarSesionCookie,
    { provide: SESION_CLIENTE, useExisting: ValidarSesionCookie },
    RolEnTaller,
    RegistrarCliente,
    SolicitarOtp,
    VerificarOtp,
    VerificarEnlace,
    IniciarSesionPersonal,
    RenovarSesion,
    CerrarSesion,
    CambiarRol,
    GestionarPersonal,
    EnviarEnlaceClave,
    DefinirClave,
    CrearAdminInicial,
    AdminInicialBootstrap,
  ],
  exports: [CambiarRol, GestionarPersonal, EnviarEnlaceClave, DefinirClave, SESION_CLIENTE],
})
export class IdentidadModule {}
