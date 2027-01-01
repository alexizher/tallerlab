import { Argon2Hasher } from '../identidad/infrastructure/argon2-hasher.js';
import { EntrarPanelPlataforma } from './application/entrar-panel-plataforma.js';
import { RenovarPanelPlataforma } from './application/renovar-panel-plataforma.js';
import {
  CUENTAS_PLATAFORMA,
  SESIONES_PLATAFORMA,
  HISTORIAL_PANEL_PLATAFORMA,
  TALLERES_PANEL_PLATAFORMA,
  VERIFICADOR_CLAVE_PLATAFORMA,
} from './domain/panel-plataforma.js';
import {
  PanelPlataformaController,
  SesionPanelPlataformaController,
} from './http/panel-plataforma.controller.js';
import { USUARIOS_PANEL_PLATAFORMA } from './domain/usuarios-panel.js';
import { ClavePanelController, PanelUsuariosController } from './http/panel-usuarios.controller.js';
import { PrismaUsuariosPanel } from './infrastructure/prisma-usuarios-panel.js';
import { PanelPlataformaGuard } from './http/panel-plataforma.guard.js';
import { PrismaCuentasPlataforma } from './infrastructure/prisma-cuentas-plataforma.js';
import { PrismaHistorialPanel } from './infrastructure/prisma-historial-panel.js';
import { PrismaTalleresPanel } from './infrastructure/prisma-talleres-panel.js';
import { TokenPanelPlataforma } from './infrastructure/token-panel-plataforma.js';
import { Module } from '@nestjs/common';
import { ConfiguracionModule } from '../configuracion/configuracion.module.js';
import { IdentidadModule } from '../identidad/identidad.module.js';
import { NotificacionesModule } from '../notificaciones/notificaciones.module.js';
import { CATALOGO_PLATAFORMA } from './domain/catalogo-plataforma.js';
import { PanelHistorialController } from './http/panel-historial.controller.js';
import { PanelBahiasController } from './http/panel-bahias.controller.js';
import { PanelPaquetesController } from './http/panel-paquetes.controller.js';
import { PanelPersonalController } from './http/panel-personal.controller.js';
import { SoporteTaller } from './http/soporte-taller.js';
import { MODELOS_PLATAFORMA } from './domain/modelos-plataforma.js';
import { PanelModelosController } from './http/panel-modelos.controller.js';
import { PrismaModelosPlataforma } from './infrastructure/prisma-modelos-plataforma.js';
import { PanelCatalogoController } from './http/panel-catalogo.controller.js';
import {
  LogoTallerPanelController,
  PanelConfiguracionController,
} from './http/panel-configuracion.controller.js';
import { PrismaCatalogoPlataforma } from './infrastructure/prisma-catalogo-plataforma.js';
import { PrismaRegistroAuditoria } from '../../shared/infrastructure/prisma-registro-auditoria.js';
import { REGISTRO_AUDITORIA } from '../../shared/domain/auditoria.js';
import { ConfirmarRegistro } from './application/confirmar-registro.js';
import { ConsultarSlug } from './application/consultar-slug.js';
import { IniciarRegistro } from './application/iniciar-registro.js';
import {
  ALTA_TALLERES,
  DIRECCIONES_TALLER,
  CONDICIONES_PRUEBA,
  HASHER_CLAVE,
  REGISTRO_PENDIENTE_REPOSITORIO,
  SECRETOS_REGISTRO,
} from './domain/puertos.js';
import { PlataformaController } from './http/plataforma.controller.js';
import { DireccionesTallerEnv } from './infrastructure/direcciones-taller-env.js';
import { Argon2HasherClave } from './infrastructure/argon2-hasher-clave.js';
import { PrismaAltaTalleres } from './infrastructure/prisma-alta-talleres.js';
import { SecretosRegistroCrypto } from './infrastructure/secretos-registro-crypto.js';
import { PrismaRegistroPendienteRepositorio } from './infrastructure/prisma-registro-pendiente.repositorio.js';

@Module({
  imports: [ConfiguracionModule, IdentidadModule, NotificacionesModule],
  controllers: [
    PlataformaController,
    PanelPlataformaController,
    SesionPanelPlataformaController,
    PanelUsuariosController,
    ClavePanelController,
    PanelBahiasController,
    PanelHistorialController,
    PanelPaquetesController,
    PanelPersonalController,
    PanelCatalogoController,
    PanelModelosController,
    LogoTallerPanelController,
    PanelConfiguracionController,
  ],
  providers: [
    EntrarPanelPlataforma,
    RenovarPanelPlataforma,
    PanelPlataformaGuard,
    { provide: USUARIOS_PANEL_PLATAFORMA, useClass: PrismaUsuariosPanel },
    { provide: CUENTAS_PLATAFORMA, useClass: PrismaCuentasPlataforma },
    { provide: SESIONES_PLATAFORMA, useClass: TokenPanelPlataforma },
    { provide: VERIFICADOR_CLAVE_PLATAFORMA, useClass: Argon2Hasher },
    { provide: HISTORIAL_PANEL_PLATAFORMA, useClass: PrismaHistorialPanel },
    { provide: TALLERES_PANEL_PLATAFORMA, useClass: PrismaTalleresPanel },
    { provide: REGISTRO_PENDIENTE_REPOSITORIO, useClass: PrismaRegistroPendienteRepositorio },
    { provide: ALTA_TALLERES, useClass: PrismaAltaTalleres },
    { provide: HASHER_CLAVE, useClass: Argon2HasherClave },
    { provide: SECRETOS_REGISTRO, useClass: SecretosRegistroCrypto },
    { provide: DIRECCIONES_TALLER, useClass: DireccionesTallerEnv },
    PrismaCatalogoPlataforma,
    SoporteTaller,
    { provide: MODELOS_PLATAFORMA, useClass: PrismaModelosPlataforma },
    { provide: CATALOGO_PLATAFORMA, useExisting: PrismaCatalogoPlataforma },
    { provide: CONDICIONES_PRUEBA, useExisting: PrismaCatalogoPlataforma },
    { provide: REGISTRO_AUDITORIA, useClass: PrismaRegistroAuditoria },
    ConsultarSlug,
    IniciarRegistro,
    ConfirmarRegistro,
  ],
})
export class PlataformaModule {}
