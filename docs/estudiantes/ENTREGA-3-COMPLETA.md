# Entrega 3: automatización de punta a punta

Automatiza flujos completos: navegador, API, base de datos y servicios emulados trabajando juntos.

## Alcance

Los flujos van en `apps/e2e/estudiantes`. El primero es obligatorio.

1. **De la reserva a la entrega.** Recibir la moto con firma, diagnosticar, proponer un repuesto,
   aprobarlo desde el enlace del cliente, pasar control de calidad, cobrar y entregar
   (RN-07 a RN-11).
2. **Cliente nuevo.** Crear la cuenta, leer el código en la bandeja de correo, registrar el vehículo,
   reservar y cancelar (RN-01 a RN-06).
3. **Caja del día.** Abrir con base, registrar un egreso, cerrar con diferencia y nota (RN-12).
4. **Suscripción.** Registrar un taller y pagar con PagoSim: una tarjeta aprobada y una rechazada.
5. **Dos talleres.** Lo creado en uno no aparece en el otro (RN-20).

## Requisitos

- Cada flujo crea sus datos. `sufijo()` y `placaUnica()`, de `apoyo.ts`, evitan choques.
- El código de acceso y los avisos se leen de los [emuladores](../EMULADORES.md), no de la base.
- El flujo 1 revisa el estado de la orden después de cada paso.
- El flujo 4 revisa la respuesta en pantalla y el pago en `/_pagos`. Necesita la pasarela
  encendida, como la deja `make todo`: corre los recorridos con el comando de abajo, no con `make e2e`.
- Al menos un flujo provoca una falla con `/_fallos` y comprueba que la aplicación se recupera.
- La suite pasa tres veces seguidas sin reintentos.

## Qué se entrega

- Los recorridos, en la rama `entrega-3`.
- `docs/grupo/entrega-3.md`, con la matriz de trazabilidad, el tiempo de cada flujo, los defectos y
  la traza de una falla con su explicación.

## Cómo comprobarla

```sh
make todo
make demo
pnpm --filter @tallerlab/e2e exec playwright test --project=estudiantes --repeat-each=3
```
