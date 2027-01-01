import { interpolar, PLANTILLAS_CORREO, validarVariables } from './plantillas-correo.js';
import { EVENTOS_AVISADOS, mensajeAnticipoSubido, mensajePara } from './mensajes.js';
import { VENTANA_WHATSAPP_MS, ventanaWhatsAppAbierta } from './ventana-whatsapp.js';

const contexto = {
  placa: 'ABC12D',
  taller: 'Taller Prueba',
  ordenId: 'o1',
  numeroOrden: 7,
  total: 130000,
};

describe('mensajes al cliente', () => {
  it('avisa el valor recalculado del anticipo antes de pagar', () => {
    const mensaje = mensajePara(
      'ordenes.repuesto_propuesto',
      {
        descripcion: 'Pastillas',
        total: 25000,
        anticipoRecalculado: true,
      },
      contexto,
    );
    expect(mensaje?.titulo).toBe('El anticipo cambió');
    expect(mensaje?.cuerpo).toContain('25.000');
    expect(mensaje?.cuerpo).toContain('antes de pagar');
  });

  it('cada evento avisado tiene texto con la placa', () => {
    const payloads: Record<string, Record<string, unknown>> = {
      'agenda.reserva_creada': { inicio: '2030-01-07T15:00:00Z' },
      'agenda.reserva_reprogramada': { inicio: '2030-01-07T15:00:00Z' },
      'ordenes.estado_cambiado': { a: 'EN_DIAGNOSTICO' },
      'ordenes.repuesto_propuesto': { descripcion: 'Kit de arrastre', total: 180000 },
      'mantenimiento.aviso_programado': { tipo: 'REPUESTO', detalle: 'Aceite', dias: 10 },
    };
    // El aviso de repuesto cancelado tiene un texto acordado que no nombra la placa.
    const sinPlaca = new Set(['ordenes.anticipo_cancelado']);
    for (const tipo of EVENTOS_AVISADOS.filter((t) => !sinPlaca.has(t))) {
      const m = mensajePara(tipo, payloads[tipo] ?? {}, contexto);
      expect(m?.cuerpo, tipo).toContain('ABC12D');
    }
  });

  it('informa el alcance de la garantía cuando el cliente aporta la pieza', () => {
    const propuesta = mensajePara(
      'ordenes.repuesto_propuesto',
      {
        descripcion: 'Bombillo',
        total: 0,
        procedencia: 'TRAIDO_POR_CLIENTE',
      },
      contexto,
    );
    const entrega = mensajePara(
      'ordenes.orden_entregada',
      {},
      {
        ...contexto,
        repuestosInstalados: ['Bombillo (Lo trajo el cliente)'],
        garantiaInstalacion: true,
      },
    );
    expect(propuesta?.cuerpo).toContain('La pieza la traes tú.');
    expect(propuesta?.botones?.[0]).toMatchObject({ texto: 'Confirmar' });
    expect(propuesta?.cuerpo).toContain('cubre únicamente la instalación');
    expect(entrega?.cuerpo).toContain('cubre únicamente la instalación');
    expect(entrega?.cuerpo).toContain('Bombillo (Lo trajo el cliente)');
  });

  it('nombra al taller y habla de vehículo, no de moto', () => {
    const entregada = mensajePara('ordenes.orden_entregada', {}, contexto);
    expect(entregada?.titulo).toBe('Gracias por confiar en Taller Prueba');
    const conRecibo = mensajePara(
      'ordenes.orden_entregada',
      {},
      {
        ...contexto,
        ordenId: 'o1',
        numeroOrden: 7,
        total: 118000,
      },
    );
    expect(conRecibo?.cuerpo).toContain('recibo de la orden 7');
    expect(conRecibo?.cuerpo).toContain('No es factura electrónica');
    expect(conRecibo?.ruta).toBe('/mi-moto/orden/o1#recibo');
    expect(mensajePara('ordenes.orden_recibida', {}, contexto)?.titulo).toBe(
      'Recibimos tu vehículo',
    );
    expect(mensajePara('ordenes.orden_lista', {}, contexto)?.titulo).toBe('Tu vehículo está listo');
    expect(mensajePara('ordenes.estado_cambiado', { a: 'EN_DIAGNOSTICO' }, contexto)?.titulo).toBe(
      'Un mecánico está revisando tu vehículo',
    );
    expect(mensajeAnticipoSubido({ descripcion: 'Pastillas' }, contexto).cuerpo).toContain(
      'El vehículo ABC12D',
    );
  });

  it('ningún aviso expone la marca del producto ni la palabra moto', () => {
    for (const tipo of EVENTOS_AVISADOS) {
      const m = mensajePara(
        tipo,
        { a: 'EN_DIAGNOSTICO', inicio: '2030-01-07T15:00:00Z' },
        contexto,
      );
      expect(`${m?.titulo} ${m?.cuerpo}`, tipo).not.toMatch(/TallerLab|\bmoto\b/i);
    }
  });

  it('avisa que el taller canceló el repuesto por falta de pago', () => {
    const m = mensajePara('ordenes.anticipo_cancelado', { descripcion: 'Pastillas' }, contexto);
    expect(m?.cuerpo).toBe('El taller canceló el repuesto Pastillas porque no se recibió el pago.');
    expect(m?.ruta).toBe('/mi-moto/orden/o1');
  });

  it('avisa a mostrador del comprobante del anticipo, con la ruta de la orden', () => {
    const m = mensajeAnticipoSubido({ descripcion: 'Pastillas de freno' }, contexto);
    expect(m.cuerpo).toContain('ABC12D');
    expect(m.cuerpo).toContain('Pastillas de freno');
    expect(m.ruta).toBe('/taller/ordenes/o1');
  });

  it('usa hora de Colombia, pesos y lleva a la orden', () => {
    expect(
      mensajePara('agenda.reserva_creada', { inicio: '2030-01-07T15:00:00Z' }, contexto)?.cuerpo,
    ).toContain('10:00');
    const lista = mensajePara('ordenes.orden_lista', {}, contexto);
    expect(lista).toMatchObject({ titulo: 'Tu vehículo está listo', ruta: '/mi-moto/orden/o1' });
    expect(lista?.cuerpo).toMatch(/130\.000/);
  });

  it('avisa el mantenimiento y los vencimientos con la fecha en palabras', () => {
    const aviso = (payload: Record<string, unknown>) =>
      mensajePara('mantenimiento.aviso_programado', payload, contexto);
    expect(aviso({ tipo: 'REPUESTO', detalle: 'Aceite 20W50', dias: 10 })).toMatchObject({
      titulo: 'Se acerca un mantenimiento',
      cuerpo: expect.stringContaining('Aceite 20W50 en unos 10 días'),
      ruta: '/mi-moto',
    });
    expect(aviso({ tipo: 'REPUESTO', detalle: 'Aceite 20W50', dias: 0 })?.cuerpo).toContain(
      'ya le toca',
    );
    const regreso = (dias: number) =>
      aviso({ tipo: 'REGRESO', detalle: 'Alineación, sin costo', dias })?.cuerpo;
    expect(regreso(7)).toContain('le toca volver al taller en unos 7 días: Alineación, sin costo.');
    expect(regreso(1)).toContain('le toca volver al taller mañana: Alineación, sin costo.');
    expect(regreso(0)).toContain('ya le toca volver al taller: Alineación, sin costo.');
    for (const tipo of ['REPUESTO', 'KM']) {
      const cuerpo = aviso({ tipo, detalle: '2027-03-31', dias: 3 })?.cuerpo ?? '';
      expect(cuerpo.endsWith(`${contexto.taller}.`)).toBe(true);
    }
    expect(aviso({ tipo: 'SOAT', detalle: '2027-03-31', dias: 30 })).toMatchObject({
      titulo: 'Tu SOAT vence pronto',
      cuerpo: expect.stringContaining('31 de marzo'),
    });
    expect(aviso({ tipo: 'TECNOMECANICA', detalle: '2027-03-04', dias: 3 })?.titulo).toBe(
      'Tu revisión técnico-mecánica vence pronto',
    );
    expect(aviso({ tipo: 'KM', detalle: '12450', dias: 0 })).toMatchObject({
      titulo: expect.stringContaining('¿Cuántos km tiene tu'),
      cuerpo: expect.stringContaining('12.450 km'),
      ruta: '/mi-moto',
    });
  });

  it('conserva los textos de SOAT y técnico-mecánica en los correos predeterminados', () => {
    const soat = mensajePara(
      'mantenimiento.aviso_programado',
      { tipo: 'SOAT', detalle: '2027-03-31' },
      contexto,
    )?.correo;
    const tecno = mensajePara(
      'mantenimiento.aviso_programado',
      { tipo: 'TECNOMECANICA', detalle: '2027-03-04' },
      contexto,
    )?.correo;
    expect(interpolar(PLANTILLAS_CORREO.soat.cuerpo, soat?.variables ?? {})).toBe(
      'El SOAT de tu ABC12D vence el 31 de marzo. Renuévalo antes de esa fecha con la aseguradora que prefieras para seguir rodando sin problema.',
    );
    expect(interpolar(PLANTILLAS_CORREO.tecnomecanica.cuerpo, tecno?.variables ?? {})).toBe(
      'La revisión técnico-mecánica de tu ABC12D vence el 4 de marzo. En el CDA revisan frenos, llantas, luces y gases. Llévala en buen estado para pasar a la primera; si quieres, la revisamos antes en el taller.',
    );
  });

  it('rechaza variables fuera del catálogo y no vuelve a interpolar valores de clientes', () => {
    for (const cuerpo of [
      '{{numeroOrden}}',
      '{{placa',
      '{{direccion}}',
      '{{{placa}}}',
      '{{placa}} }}',
    ]) {
      expect(validarVariables('soat', { asunto: 'Aviso', cuerpo })).toBe(false);
    }
    expect(
      validarVariables('soat', {
        asunto: 'Hola {{nombreCliente}}',
        cuerpo: '{{placa}} {{fechaVencimiento}} {{enlace}}',
      }),
    ).toBe(true);
    expect(interpolar('{{nombreCliente}}', { nombreCliente: '{{placa}}', placa: 'ABC12D' })).toBe(
      '{{placa}}',
    );
  });

  it('no avisa estados internos ni eventos desconocidos', () => {
    expect(mensajePara('ordenes.estado_cambiado', { a: 'CONTROL_CALIDAD' }, contexto)).toBeNull();
    expect(mensajePara('inventario.stock_bajo', {}, contexto)).toBeNull();
  });
});

describe('ventana de WhatsApp', () => {
  const ahora = new Date('2030-01-07T12:00:00Z');

  it('está abierta solo dentro de las 24 h siguientes al último mensaje del cliente', () => {
    expect(ventanaWhatsAppAbierta(null, ahora)).toBe(false);
    expect(ventanaWhatsAppAbierta(new Date(ahora.getTime() - 60_000), ahora)).toBe(true);
    expect(ventanaWhatsAppAbierta(new Date(ahora.getTime() - VENTANA_WHATSAPP_MS), ahora)).toBe(
      false,
    );
    expect(ventanaWhatsAppAbierta(new Date(ahora.getTime() + 60_000), ahora)).toBe(false);
  });
});
