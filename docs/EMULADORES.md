# Servicios externos emulados

`apps/emuladores` reemplaza a los proveedores que usaría una instalación real. La API le habla por
HTTP igual que a un proveedor, así que se pueden probar los envíos, las respuestas y las fallas sin
salir del equipo. Corre en http://localhost:4010 y guarda en memoria: al reiniciarlo queda vacío.

| Servicio         | Qué hace la aplicación           | Dónde se ve                          |
| ---------------- | -------------------------------- | ------------------------------------ |
| Correo           | Códigos, enlaces y avisos        | http://localhost:4010                |
| WhatsApp         | Avisos y respuestas con palabras | http://localhost:4010/whatsapp/chat  |
| Telegram         | Bot de reservas y consultas      | http://localhost:4010/telegram/chat  |
| Push             | Notificaciones del navegador     | http://localhost:4010 (canal `push`) |
| Captcha          | Protege los formularios públicos | Apagado hasta correr `make captcha`  |
| Pasarela PagoSim | Cobra la suscripción del taller  | http://localhost:4010/pagos          |

## Leer lo que se envió

La bandeja de http://localhost:4010 muestra los mensajes de los canales. Desde una prueba conviene
la versión JSON:

```sh
curl 'http://localhost:4010/_mensajes'
curl 'http://localhost:4010/_mensajes?canal=correo&para=marcela@correo.example'
curl -X DELETE 'http://localhost:4010/_mensajes'
```

Cada mensaje trae `canal`, `para`, `asunto`, `texto`, `recibidoEn` y `original`, que es el cuerpo que
mandó la API. El envío ocurre en segundo plano: una prueba debe esperar unos segundos a que aparezca.

## Pagar con PagoSim

La suscripción se paga en Suscripción, dentro del panel del taller. El taller de demostración está
exento de cobro, así que registra uno nuevo en http://localhost:3001 para probar el pago.

| Tarjeta             | Resultado |
| ------------------- | --------- |
| 4242 4242 4242 4242 | Aprobada  |
| 4000 0000 0000 0002 | Rechazada |
| 4000 0000 0000 0259 | Pendiente |
| 4000 0000 0000 9995 | Fallida   |

Usa cualquier fecha futura y tres dígitos de seguridad. No escribas una tarjeta real.

Tras un rechazo, la pantalla pide esperar 10 minutos (RN-22). Para no esperar mientras pruebas, borra
la marca en la consola del navegador: `localStorage.removeItem('tallerlab.pago-rechazado')`.

Un pago pendiente se resuelve en http://localhost:4010/pagos o con la API de control. El emulador
manda entonces la confirmación firmada a TallerLab, como lo haría la pasarela:

```sh
curl 'http://localhost:4010/_pagos'
curl -X POST 'http://localhost:4010/_pagos/<ref>/resolver' \
  -H 'Content-Type: application/json' -d '{"desenlace":"aprobada"}'
```

`desenlace` acepta `aprobada`, `rechazada`, `pendiente` y `fallida`. La mayor parte de
`make e2e` corre con `PAYMENTS_PROVIDER=off`, que cobra dentro de la API sin pasar por PagoSim. Al
terminar, el comando vuelve a encender la pasarela.

## Conversar con el bot

En http://localhost:4010/telegram/chat escribe `/start` y sigue los botones. La página hace de
teléfono: lo que envías llega al webhook de la API y la respuesta aparece en el mismo chat.
http://localhost:4010/whatsapp/chat funciona igual para WhatsApp.

```sh
curl -X POST 'http://localhost:4010/_telegram' \
  -H 'Content-Type: application/json' -d '{"chat":"1001","texto":"/start"}'
```

El bot atiende a un taller cuando administración lo activa en Avisos.

## Provocar fallas

Sirve para probar reintentos y mensajes de error. Este ejemplo hace que los próximos dos correos
respondan 500:

```sh
curl -X POST 'http://localhost:4010/_fallos' \
  -H 'Content-Type: application/json' -d '{"servicio":"correo","estado":500,"veces":2}'
curl -X DELETE 'http://localhost:4010/_fallos'
```

`servicio` acepta `correo`, `telegram`, `whatsapp`, `push`, `turnstile` y `pagosim`.

## Captcha

`make captcha` reinicia la API con el captcha encendido. La casilla emulada aprueba por defecto. Para
simular un rechazo, abre la consola del navegador y recarga después de escribir:

```js
localStorage.setItem('emulador.captcha', 'fallar');
```

`localStorage.removeItem('emulador.captcha')` lo deja como estaba y `make reiniciar S=api` lo apaga.

## Lo que no se emula

Los botones de WhatsApp y de Google Maps abren el sitio público de esos servicios, pero la aplicación
no les envía datos por su cuenta. En una clase sin internet, esos enlaces no cargan.
