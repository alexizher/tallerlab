# TallerLab

Aplicación para talleres de motos y carros: reservas, órdenes de trabajo, aprobación de repuestos, pagos,
inventario y caja. Está preparada para la materia Pruebas de software: corre completa en un equipo,
sin cuentas ni llaves de proveedores.

Los datos son ficticios. El correo, WhatsApp, Telegram, las notificaciones push, el captcha y la
pasarela de pagos los reemplaza un [servicio de emuladores](docs/EMULADORES.md). Las llaves del
repositorio son de prueba y no abren nada fuera de este entorno.

## Arranque

Necesitas Podman o Docker con compose, `make` y unos 6 GB libres en disco. En Windows, trabaja
dentro de WSL2.

```sh
git clone <url-del-repositorio> tallerlab
cd tallerlab
make todo    # construye y levanta los servicios
make demo    # crea el taller de demostración con datos ficticios
```

La primera construcción tarda varios minutos. Después abre http://taller-demo.localhost:3001/entrar.

| Rol            | Correo                        | Contraseña         |
| -------------- | ----------------------------- | ------------------ |
| Administración | `admin@tallerlab.example`     | `admin-local-1234` |
| Recepción      | `recepcion@tallerlab.example` | `demo-local-1234`  |
| Mecánico       | `mecanico@tallerlab.example`  | `demo-local-1234`  |

Los clientes entran con un código que llega al correo. Prueba con `marcela@correo.example` en
http://taller-demo.localhost:3001/ingresar y lee el código en http://localhost:4010.

## Servicios

Cada servicio corre en su propio contenedor y se puede levantar solo. `make` sin argumentos lista
los comandos.

| Comando           | Servicio                          | Dirección                         |
| ----------------- | --------------------------------- | --------------------------------- |
| `make db`         | PostgreSQL 16                     | `localhost:55433`                 |
| `make storage`    | Almacenamiento S3 (SeaweedFS)     | http://localhost:8333             |
| `make emuladores` | Servicios externos emulados       | http://localhost:4010             |
| `make api`        | API, con los tres anteriores      | http://localhost:3000/health      |
| `make web`        | Web, con la API y lo que necesita | http://taller-demo.localhost:3001 |
| `make todo`       | Los cinco                         |                                   |

Para el día a día:

```sh
make estado             # qué está corriendo
make logs S=api         # registros de un servicio
make reiniciar S=web    # reconstruye uno después de cambiar código
make detener            # apaga y conserva los datos
make limpiar            # apaga y borra los datos
```

El Makefile usa Podman si lo encuentra. Para forzar Docker: `make todo MOTOR=docker`.

## Pruebas

```sh
make instalar             # una vez: dependencias (Node 24 y pnpm 11)
make pruebas-unitarias    # unitarias de la API, sin base de datos
make pruebas-api          # API completa, con PostgreSQL
make pruebas-web          # lógica del front
make cobertura            # reporte en apps/api/coverage/index.html
make e2e                  # recorridos en navegador, dentro de un contenedor
```

La [guía de pruebas](docs/PRUEBAS.md) explica cómo está armada cada suite y cómo escribir una nueva.

## Documentación

| Documento                                             | Para qué sirve                                     |
| ----------------------------------------------------- | -------------------------------------------------- |
| [Índice de la documentación](docs/README.md)          | Orden de lectura, temas de la materia y estado     |
| [Reglas de negocio](docs/REGLAS-DE-NEGOCIO.md)        | Lo que el sistema debe hacer. Base de los casos    |
| [Historias de usuario](docs/historias/README.md)      | Qué hace cada persona, con criterios de aceptación |
| [Flujos](docs/diagramas/flujos.md)                    | Estados de una orden, reserva, cotización y pago   |
| [Modelo de datos](docs/diagramas/modelo-de-datos.md)  | Tablas y relaciones                                |
| [Guía de pruebas](docs/PRUEBAS.md)                    | Suites, herramientas, ejemplos y cobertura         |
| [Emuladores](docs/EMULADORES.md)                      | Leer correos, pagar, conversar con el bot, fallas  |
| [Rutas de la API](docs/API.md)                        | Método, ruta y rol requerido                       |
| [Arquitectura](docs/ARQUITECTURA.md)                  | Capas, aislamiento entre talleres y suscripción    |
| [Fichas técnicas](docs/FICHAS.md)                     | Catálogo ficticio de modelos                       |
| [Entregas y seguimientos](docs/estudiantes/README.md) | Enunciados y plantillas del curso                  |

<!-- docente -->

Si eres docente, empieza por la [guía del docente](docs/docente/README.md): cómo generar la versión
con faltantes, sembrar defectos y comparar lo que entregan los grupos.
<!-- /docente -->

## Estructura

| Carpeta                                       | Contenido                                    |
| --------------------------------------------- | -------------------------------------------- |
| `apps/api`                                    | API en NestJS 12 con Prisma y PostgreSQL     |
| `apps/web`                                    | Front en Next.js 16                          |
| `apps/emuladores`                             | Reemplazo local de los servicios externos    |
| `apps/e2e`                                    | Recorridos de Playwright                     |
| `packages/contracts`                          | Esquemas Zod que comparten la API y la web   |
| `packages/tsconfig`, `packages/eslint-config` | Configuración compartida                     |
| `infra`                                       | Compose, Dockerfiles y datos de demostración |

## Desarrollo con recarga en caliente

```sh
make instalar
make db storage emuladores
cp apps/api/.env.example apps/api/.env
pnpm --filter @tallerlab/api exec prisma migrate deploy
pnpm dev
```

Si ya habías levantado la API o la web en contenedores, apágalas antes con `make detener S=api` y
`make detener S=web`, porque usan los mismos puertos.

## Problemas frecuentes

- **"Port is already allocated".** Otro programa usa el 3000, 3001, 4010, 8333 o 55433. Ciérralo y
  repite el comando.
- **`taller-demo.localhost` no abre.** Chrome y Firefox lo resuelven solos. Si tu navegador no lo
  hace, agrega `127.0.0.1 taller-demo.localhost` a `/etc/hosts`.
- **La web dice que el taller no existe.** Falta `make demo`.
- **"Demasiadas solicitudes".** La API limita las peticiones por minuto. Espera un minuto.
- **Cambié código y no se ve.** Reconstruye el servicio con `make reiniciar S=api` o `S=web`.
