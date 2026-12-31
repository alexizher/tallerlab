import { randomInt } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  codigoDeAcceso,
  enlaceDeConfirmacion,
  placaUnica,
  prepararTaller,
  sufijo,
} from './apoyo.js';

test('un cliente nuevo crea su cuenta, reserva registrando el vehículo ahí mismo y cancela', async ({
  page,
}) => {
  const { paquete } = await prepararTaller();
  const email = `cliente.${sufijo()}@correo.example`;
  const placa = placaUnica();

  await page.goto('/registro');
  await page.getByLabel('Nombre').fill('Cliente de prueba');
  await page.getByLabel('Correo').fill(email);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await expect(page.getByText('Cuenta creada')).toBeVisible();

  await page.getByLabel('Tu correo').fill(email);
  await page.getByRole('button', { name: 'Enviarme el enlace para entrar' }).click();
  await expect(page.getByLabel('Código')).toBeVisible();
  await page.getByLabel('Código').fill(await codigoDeAcceso(email));
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/mi-moto$/);

  // Primera vez: el vehículo se registra en la misma caja de reservar, sin el año.
  await page.goto('/reservar');
  await page.getByText(paquete).click();
  // Se pasa al mes siguiente: la noche del último día del mes, este ya no tiene horas.
  // Se toma el último día con horas del calendario: así la reserva queda a más de 2 horas
  // y se puede cancelar.
  await page.getByRole('button', { name: 'Mes siguiente' }).click();
  await page
    .getByRole('button', { name: /con horas libres/ })
    .last()
    .click();
  const horas = page.getByRole('button', { name: /a\. m\.|p\. m\./ });
  await expect(horas.first()).toBeVisible();
  await horas.last().click();
  await page.getByLabel('Placa').fill(placa.toLowerCase());
  await page.getByLabel('Marca').fill('Nativa');
  await page.getByLabel('Modelo').fill('NB 190');
  await page.getByLabel('Cilindraje (cc)').fill('190');
  await page.getByLabel('Kilometraje aproximado').fill('8000');
  // El celular es único por cliente: uno distinto en cada corrida.
  await page.getByLabel(/Tu celular/).fill(`3${String(randomInt(100_000_000, 999_999_999))}`);
  await page.getByRole('button', { name: 'Guardar y reservar' }).click();

  await expect(page).toHaveURL(/\/mi-moto$/);
  // Next deja la página anterior oculta en el DOM, y el selector también nombra el paquete.
  await expect(page.getByText(paquete, { exact: true })).toBeVisible();

  // Escoge otra hora con la cita pendiente: se le muestra la que tiene y la puede mover.
  await page.goto('/reservar');
  await page.getByText(paquete).click();
  await page.getByRole('button', { name: 'Mes siguiente' }).click();
  await page
    .getByRole('button', { name: /con horas libres/ })
    .last()
    .click();
  await page
    .getByRole('button', { name: /a\. m\.|p\. m\./ })
    .first()
    .click();
  await expect(page.getByText(/ya tiene cita el/)).toBeVisible();
  await page.getByRole('button', { name: 'Moverla a esta hora' }).click();
  await expect(page).toHaveURL(/\/mi-moto$/);

  await page.getByRole('button', { name: 'Cancelar reserva' }).click();
  await expect(page.getByRole('link', { name: 'Reservar turno' })).toBeVisible();
});

test('sin sesión, mi vehículo lleva a entrar', async ({ page }) => {
  await page.goto('/mi-moto');
  await expect(page).toHaveURL(/\/ingresar$/);
});

test('la pantalla de entrada habla de vehículo y firma con TallerLab', async ({ page }) => {
  await page.goto('/ingresar');
  await expect(page.getByRole('heading', { name: 'Entra para ver tu vehículo' })).toBeVisible();
  await expect(page.getByText('con TallerLab')).toBeVisible();
});

test('sin sesión se ven las horas libres y al escoger una se ofrece reservar como invitado o entrar', async ({
  page,
}) => {
  await prepararTaller();
  await page.goto('/reservar');
  // Sin escoger paquete: el mecánico revisa y decide.
  await page.getByText('Dejarlo con el mecánico').click();
  await page
    .getByLabel('¿Qué le pasa o qué quieres que le hagan? (opcional)')
    .fill('Suena al frenar');
  const horas = page.getByRole('button', { name: /a\. m\.|p\. m\./ });
  await expect(horas.first()).toBeVisible();
  await horas.last().click();
  await expect(
    page.getByLabel('¿Qué le pasa o qué quieres que le hagan? (opcional)'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reservar como invitado' })).toBeVisible();
  await page.getByRole('button', { name: 'Entrar y reservar' }).click();
  await expect(page).toHaveURL(/\/ingresar$/);
});

test('un invitado pide la reserva, la confirma con el enlace del correo, abre su enlace y luego entra con el mismo correo a la misma moto', async ({
  page,
}) => {
  await prepararTaller();
  const email = `invitado.${sufijo()}@correo.example`;
  const placa = placaUnica();

  await page.goto('/reservar');
  await page.getByText('Dejarlo con el mecánico').click();
  // El último día con horas deja la reserva a más de 2 horas, como en las otras pruebas.
  await page.getByRole('button', { name: 'Mes siguiente' }).click();
  await page
    .getByRole('button', { name: /con horas libres/ })
    .last()
    .click();
  const horas = page.getByRole('button', { name: /a\. m\.|p\. m\./ });
  await expect(horas.first()).toBeVisible();
  await horas.nth(1).click();
  await page.getByRole('button', { name: 'Reservar como invitado' }).click();

  // Cada dato explica para qué se pide, quién lo usa y si es obligatorio.
  await expect(
    page.getByText(/Obligatorio\. Para enviarte el enlace que confirma la cita/),
  ).toBeVisible();
  await expect(page.getByText(/Opcional\. Solo si quieres que el taller te escriba/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cómo usamos tus datos' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Leer la política de tratamiento de datos' }),
  ).toHaveAttribute('href', '/privacidad');

  await page.getByLabel('Nombre').fill('Invitado de prueba');
  await page.getByLabel('Correo').fill(email);
  await page.getByLabel('Placa').fill(placa.toLowerCase());
  await page.getByLabel('Marca').fill('Nativa');
  await page.getByLabel('Modelo').fill('NB 190');
  await page.getByLabel('Cilindraje (cc)').fill('190');
  await page.getByLabel('Kilometraje aproximado').fill('8000');
  // Sin aceptar el tratamiento de datos no se envía nada.
  await page.getByRole('button', { name: 'Confirmar reserva' }).click();
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeHidden();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Confirmar reserva' }).click();

  // Aún no hay reserva: hay que abrir el enlace del correo.
  await expect(page.getByRole('heading', { name: 'Revisa tu correo' })).toBeVisible();
  await page.goto(await enlaceDeConfirmacion(email));
  await expect(page.getByRole('heading', { name: 'Confirma tu cita' })).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar mi cita' }).click();

  await expect(page.getByRole('heading', { name: 'Reserva confirmada' })).toBeVisible();
  const enlace = page.getByRole('link', { name: /\/m\// });
  await expect(enlace).toBeVisible();
  // La cuenta es opcional y se explica sin bloquear nada.
  await expect(page.getByRole('heading', { name: /¿Quieres una cuenta\?/ })).toBeVisible();
  const direccion = await enlace.getAttribute('href');

  // El enlace de seguimiento abre la moto sin sesión.
  await page.goto(direccion ?? '');
  await expect(
    page.getByRole('img', { name: `Placa ${placa.slice(0, 3)} ${placa.slice(3)}` }),
  ).toBeVisible();

  // Registrarse después: entrar con el mismo correo da la misma moto, sin duplicados.
  await page.goto('/ingresar');
  await page.getByLabel('Tu correo').fill(email);
  await page.getByRole('button', { name: 'Enviarme el enlace para entrar' }).click();
  await expect(page.getByLabel('Código')).toBeVisible();
  await page.getByLabel('Código').fill(await codigoDeAcceso(email));
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/mi-moto$/);
  await expect(
    page.getByRole('img', { name: `Placa ${placa.slice(0, 3)} ${placa.slice(3)}` }),
  ).toHaveCount(1);
});
