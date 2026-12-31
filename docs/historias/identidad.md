# Ingreso, sesión y personal

## HU-IDE-01: Crear mi cuenta de cliente

Como cliente quiero registrarme en la página de mi taller para reservar y seguir mis vehículos.

- Dado que no acepto el tratamiento de datos, cuando me registro, entonces la cuenta no se crea.
- Dado que acepto, cuando me registro, entonces queda la fecha de autorización y una auditoría.
- Dado un correo ya registrado en el taller, cuando me registro, entonces lo rechaza y me pide entrar con código.
- Dada una cuenta que ya existe en otro taller, cuando me registro en este, entonces se reutiliza la cuenta y la respuesta es igual a la de un correo nuevo.

Dónde está: `apps/web/src/app/(cliente)/registro/page.tsx`; `POST /auth/registro`;
`apps/api/test/identidad.int-spec.ts`, `apps/api/test/clientes-multi-taller.int-spec.ts`,
`apps/e2e/tests/cliente.spec.ts`.

## HU-IDE-02: Entrar sin contraseña

Como cliente quiero entrar con un código o un enlace enviado a mi correo para no recordar claves.

- Dado mi correo, cuando pido el código, entonces llega con el nombre del taller.
- Dado un correo sin cuenta, cuando lo pido, entonces la respuesta es igual y no sale correo.
- Dado un código, cuando fallo cinco veces, entonces ya no sirve aunque después escriba el correcto.
- Dado que pido otro código, cuando uso el anterior, entonces no sirve.
- Dado el enlace del correo, cuando lo abro, entonces entro una sola vez; vencido, inventado o de otro taller se rechaza.
- Dado que soy cliente, cuando intento entrar con contraseña, entonces no se permite.

Dónde está: `apps/web/src/app/(cliente)/ingresar/page.tsx`, `apps/web/src/app/acceso/page.tsx`;
`POST /auth/otp/solicitar`, `POST /auth/otp/verificar`, `POST /auth/enlace`;
`apps/api/test/identidad.int-spec.ts`, `apps/e2e/tests/acceso-correo.spec.ts`.

## HU-IDE-03: Entrar como personal del taller

Como persona del personal quiero entrar con correo y contraseña para usar el panel.

- Dada la contraseña correcta, cuando entro, entonces queda una cookie de sesión segura; con la incorrecta, no.
- Dadas seis peticiones de login en un minuto, cuando llega la sexta, entonces responde 429.
- Dado que solo tengo membresía en el taller A, cuando uso el subdominio B, entonces no entro.
- Dado que me quitan el acceso, cuando hago la siguiente petición, entonces mi sesión en ese taller deja de servir.
- Dado un slug inexistente, cuando llamo a la API, entonces responde 404 `TALLER_NO_EXISTE`.
- Dado un taller suspendido, cuando entro, entonces responde 403 `TALLER_SUSPENDIDO`.
- Dado que no tengo sesión, cuando abro `/taller`, entonces me lleva a entrar.

Dónde está: `apps/web/src/app/entrar/page.tsx`; `POST /auth/login`;
`apps/api/test/identidad.int-spec.ts`, `apps/api/test/sesion-por-taller.int-spec.ts`,
`apps/e2e/tests/taller.spec.ts`.

## HU-IDE-04: Mantener la sesión

Como usuario quiero que la sesión se renueve sola para no volver a ingresar mientras trabajo.

- Dado un acceso vencido, cuando la pantalla renueva, entonces sigue abierta.
- Dada una cookie de renovación ya usada fuera del margen, cuando alguien la repite, entonces se detecta la reutilización.
- Dado que cierro sesión, cuando se usa la cookie anterior, entonces no sirve.
- Dada la API caída al abrir, cuando vuelve, entonces la sesión se recupera sin pedir ingreso.

Dónde está: todas las pantallas con sesión; `POST /auth/refresh`, `POST /auth/logout`;
`apps/api/test/identidad.int-spec.ts`, `apps/e2e/tests/sesion-estable.spec.ts`.

## HU-IDE-05: Administrar el personal

Como administración del taller quiero crear, desactivar y cambiar el rol de mi personal para
controlar quién entra.

- Dado un correo nuevo, cuando creo un mecánico o recepción, entonces recibe un enlace para poner su contraseña.
- Dado un correo ya usado en el taller, cuando lo creo de nuevo, entonces se rechaza.
- Dado el tope de usuarios del plan, cuando activo otro, entonces responde 403 `LIMITE_DEL_PLAN`.
- Dado que soy administración, cuando intento desactivarme o desactivar a otra persona administradora, entonces no se permite.
- Dada una persona mecánica, cuando la hago administradora, entonces entra con ese rol; a otra administradora no se le cambia.
- Dado que no soy `ADMIN`, cuando uso estas rutas, entonces responde 403.
- Dado el superadmin oculto, cuando listo el personal, entonces no aparece.

Dónde está: `apps/web/src/app/(taller)/taller/configuracion/personal/page.tsx`;
`GET /usuarios/personal`, `POST /usuarios/personal`, `PATCH /usuarios/:id/activo`,
`PATCH /usuarios/:id/rol`, `POST /usuarios/:id/enlace-clave`;
`apps/api/test/personal.int-spec.ts`, `apps/api/test/limites-plan.int-spec.ts`.

## HU-IDE-06: Poner o recuperar la contraseña

Como persona del personal quiero definir mi contraseña desde un enlace para recuperar el acceso.

- Dado un enlace válido, cuando pongo una contraseña, entonces entro y el enlace no sirve dos veces.
- Dado un enlace inventado o una contraseña corta, cuando envío, entonces se rechaza.
- Dado un enlace nuevo, cuando uso el viejo, entonces no sirve.
- Dado que olvidé la contraseña, cuando pido el enlace con un correo ajeno, entonces responde igual y no sale correo.
- Dada una contraseña nueva, cuando se guarda, entonces se cierran las sesiones abiertas.

Dónde está: `apps/web/src/app/definir-clave/page.tsx`; `POST /auth/clave`, `POST /auth/olvide-clave`;
`apps/api/test/personal.int-spec.ts`.
