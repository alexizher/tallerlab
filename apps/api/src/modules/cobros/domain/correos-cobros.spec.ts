import {
  correoDeAviso,
  correoDePago,
  correoDeRenovacion,
  SOPORTE_COBROS,
} from './correos-cobros.js';

const datos = {
  nombre: 'Motos Demo',
  bill: 'TLB-123',
  enlace: 'https://motos-demo.tallerlab.example/taller/suscripcion',
  razon: 'Fondos insuficientes',
};
describe('correos de cobros', () => {
  it.each(['FALLO', 'PENDIENTE', 'ABANDONADO'] as const)(
    '%s explica el siguiente paso y el soporte',
    (tipo) => {
      for (const interno of [false, true]) {
        const correo = correoDePago(tipo, datos, interno);
        expect(correo.texto).toContain(datos.enlace);
        expect(correo.texto).toContain(datos.razon);
        expect(correo.texto).toContain(SOPORTE_COBROS);
        expect(correo.texto).toContain(
          tipo === 'FALLO' ? 'No haremos otro intento automático' : 'evitar un cobro doble',
        );
      }
    },
  );
  it('FALLO con reintento futuro da la fecha y el enlace para pagar ya', () => {
    const texto = correoDePago('FALLO', {
      ...datos,
      proximoReintento: new Date('2027-03-05T15:00:00Z'),
    }).texto;
    expect(texto).toContain('Reintentaremos el cobro el 5 de marzo de 2027.');
    expect(texto).toContain(datos.enlace);
    expect(texto).not.toContain('No haremos otro intento automático');
  });
  it('FALLO sin reintento avisa de la mora', () => {
    const texto = correoDePago('FALLO', { ...datos, proximoReintento: null }).texto;
    expect(texto).toContain(
      'No haremos otro intento automático. Revisa el medio de pago y vuelve a pagar desde Suscripción.',
    );
    expect(texto).toContain(datos.enlace);
  });
  it('omite la razón ausente', () => {
    expect(correoDePago('FALLO', { ...datos, razon: null }).texto).not.toContain('Razón');
  });
  it('incluye soporte en renovación aprobada y fin de prueba', () => {
    expect(correoDeRenovacion(datos.bill, datos.enlace).texto).toContain(SOPORTE_COBROS);
    for (const tipo of ['PRUEBA_3_DIAS', 'PRUEBA_1_DIA', 'SOLO_LECTURA'] as const) {
      expect(
        correoDeAviso(tipo, { ...datos, pruebaHasta: new Date('2026-12-27T23:00:00Z') }).texto,
      ).toContain(SOPORTE_COBROS);
    }
  });
});
