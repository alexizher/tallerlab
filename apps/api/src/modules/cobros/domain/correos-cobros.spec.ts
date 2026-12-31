import { correoDeAviso, correoDePago, SOPORTE_COBROS } from './correos-cobros.js';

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
  it('PENDIENTE dice que la activación es automática y que llegará otro aviso', () => {
    const { texto } = correoDePago('PENDIENTE', datos);
    expect(texto).toContain('la suscripción se activa sola');
    expect(texto).toContain('Te avisaremos');
  });
  it('APROBADO dice hasta cuándo queda activa, sin la razón de la pasarela', () => {
    const { asunto, texto } = correoDePago('APROBADO', {
      ...datos,
      activaHasta: new Date('2027-01-29T03:00:00Z'),
    });
    expect(asunto).toBe('Tu suscripción de TallerLab está activa');
    expect(texto).toContain('activa hasta el 28 de enero de 2027');
    expect(texto).not.toContain(datos.razon);
    expect(texto).toContain(SOPORTE_COBROS);
  });
  it('el primer pago da la bienvenida con el enlace de reservas y los primeros pasos', () => {
    const primero = { ...datos, primerPago: true, activaHasta: new Date('2027-01-29T15:00:00Z') };
    const { asunto, texto } = correoDePago('APROBADO', primero);
    expect(asunto).toBe('Motos Demo ya está activo en TallerLab');
    expect(texto).toContain('está activa hasta el 29 de enero de 2027');
    for (const camino of ['reservar', 'taller/configuracion/marca', 'taller/configuracion/horario'])
      expect(texto).toContain(`https://motos-demo.tallerlab.example/${camino}`);
    expect(texto).toContain('TLB-123');
    expect(correoDePago('APROBADO', primero, true).asunto).toBe('Pago aprobado: Motos Demo');
  });
  it('incluye la razón que envía la pasarela', () => {
    const { texto } = correoDePago('FALLO', { ...datos, razon: 'Control de riesgo de PagoSim' });
    expect(texto).toContain('Razón informada por PagoSim: Control de riesgo de PagoSim');
  });
  it('omite la razón ausente', () => {
    expect(correoDePago('FALLO', { ...datos, razon: null }).texto).not.toContain('Razón');
  });
  it('incluye soporte en los avisos de fin de prueba', () => {
    for (const tipo of ['PRUEBA_3_DIAS', 'PRUEBA_1_DIA', 'SOLO_LECTURA'] as const) {
      expect(
        correoDeAviso(tipo, { ...datos, pruebaHasta: new Date('2026-12-27T23:00:00Z') }).texto,
      ).toContain(SOPORTE_COBROS);
    }
  });
});
