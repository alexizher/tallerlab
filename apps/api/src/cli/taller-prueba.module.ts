import { Inject, Injectable, Module } from '@nestjs/common';
import { IdentidadModule } from '../modules/identidad/identidad.module.js';
import { EnviarEnlaceClave } from '../modules/identidad/application/enlace-clave.js';
import { Email } from '../modules/identidad/domain/email.js';
import { RELOJ, type Reloj } from '../shared/domain/index.js';
import { AlmacenModule } from '../shared/infrastructure/almacen/almacen.module.js';
import { AuthModule } from '../shared/infrastructure/auth/auth.module.js';
import { ConfigModule } from '../shared/infrastructure/config/config.module.js';
import { PrismaModule } from '../shared/infrastructure/prisma/prisma.module.js';
import { PrismaPlataforma } from '../shared/infrastructure/prisma/prisma-plataforma.service.js';
import { ContextoTaller } from '../shared/infrastructure/taller/contexto-taller.js';
import { RelojModule } from '../shared/infrastructure/reloj.module.js';

@Injectable()
export class CrearTallerPrueba {
  constructor(
    private readonly prisma: PrismaPlataforma,
    private readonly enlaces: EnviarEnlaceClave,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async ejecutar(entrada: { slug: string; nombre: string; email: string; dias: number }) {
    const { slug, dias } = entrada;
    const nombre = entrada.nombre.trim();
    const email = Email.crear(entrada.email);
    if (slug.length > 63 || !/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(slug))
      throw new Error('El slug debe ser una etiqueta de subdominio válida.');
    if (!nombre || !email.ok)
      throw new Error('Indica el nombre y un correo de administrador válido.');
    const pruebaHasta = new Date(this.reloj.ahora());
    pruebaHasta.setUTCDate(pruebaHasta.getUTCDate() + dias);
    if (!Number.isSafeInteger(dias) || dias < 1 || !Number.isFinite(pruebaHasta.getTime()))
      throw new Error('Los días de prueba deben ser un número entero positivo.');

    const { tallerId, usuario } = await this.prisma.$transaction(async (tx) => {
      const [taller] = await tx.taller.createManyAndReturn({
        data: { slug, nombre, plan: 'TALLER', estado: 'PRUEBA', pruebaHasta },
        select: { id: true },
        skipDuplicates: true,
      });
      if (!taller) throw new Error(`Ya existe un taller con el slug "${slug}".`);
      const tallerId = taller.id;
      await tx.usuario.createMany({ data: { email: email.value.valor }, skipDuplicates: true });
      const usuario = await tx.usuario.findUniqueOrThrow({
        where: { email: email.value.valor },
        select: { id: true, activo: true, superadmin: true, hashPassword: true },
      });
      if (!usuario.activo || usuario.superadmin)
        throw new Error(
          'El administrador debe tener una cuenta activa y ajena al soporte de plataforma.',
        );

      await tx.configuracionTaller.create({ data: { tallerId, nombre } });
      await tx.membresia.create({ data: { tallerId, usuarioId: usuario.id, rol: 'ADMIN' } });
      return { tallerId, usuario };
    });

    // La cuenta existente puede entrar con su clave sin un enlace que la sustituya.
    if (usuario.hashPassword) return { tallerId, pruebaHasta, correoEnviado: false };
    try {
      const envio = await ContextoTaller.ejecutar(tallerId, () =>
        this.enlaces.ejecutar(usuario.id, tallerId),
      );
      if (!envio.ok) throw new Error(envio.error);
    } catch (causa) {
      throw new Error(
        `El taller "${slug}" se creó, pero falló la invitación. Pide al administrador que use "¿Olvidaste tu contraseña?" en su subdominio.`,
        { cause: causa },
      );
    }
    return { tallerId, pruebaHasta, correoEnviado: true };
  }
}

@Module({
  imports: [ConfigModule, PrismaModule, RelojModule, AuthModule, AlmacenModule, IdentidadModule],
  providers: [CrearTallerPrueba],
})
export class TallerPruebaModule {}
