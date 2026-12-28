import type { VehiculosAtendidos, VistaPublicaMoto } from '@tallerlab/contracts';
import type { EntradaAltaInvitado } from '../../../shared/domain/index.js';
import type { ClienteVista } from '../domain/cliente.js';
import type { MotoVista } from '../domain/moto.js';
import type { ClienteRepositorio, EnlacesMoto, MotoRepositorio } from '../domain/puertos.js';
import { AltaInvitado } from './alta-invitado.js';
import { EnlaceMoto } from './enlace-moto.js';
import { ObtenerMoto } from './obtener-moto.js';
import { RegistrarMoto } from './registrar-moto.js';

const TALLER = '11111111-1111-4111-8111-111111111111';
const AHORA = new Date('2030-01-06T17:00:00Z');

/** Clientes, motos y enlaces del taller en memoria: lo justo para recorrer el caso de uso. */
class Mundo {
  readonly clientes: ClienteVista[] = [];
  readonly motos: MotoVista[] = [];
  readonly personal = new Set<string>();
  readonly celulares = new Set<string>();
  readonly tokens = new Map<string, string>();
  vehiculos: VehiculosAtendidos = 'AMBOS';
  readonly auditoria: { accion: string; usuarioId: string | null }[] = [];
  private contador = 0;
  private readonly nuevoId = () =>
    `00000000-0000-4000-8000-${String(++this.contador).padStart(12, '0')}`;

  private readonly repoClientes: ClienteRepositorio = {
    buscarPorUsuario: (usuarioId) =>
      Promise.resolve(this.clientes.find((c) => c.usuarioId === usuarioId) ?? null),
    buscarPorId: (id) => Promise.resolve(this.clientes.find((c) => c.id === id) ?? null),
    existeEmail: (email) =>
      Promise.resolve(this.personal.has(email) || this.clientes.some((c) => c.email === email)),
    existeTelefono: (huella) => Promise.resolve(this.celulares.has(huella)),
    crearConUsuario: (datos) => {
      const cliente: ClienteVista = {
        id: this.nuevoId(),
        usuarioId: this.nuevoId(),
        email: datos.email,
        nombre: datos.nombre,
        telefonoCifrado: datos.telefonoCifrado,
        documentoCifrado: null,
        aceptaTratamientoEn: datos.aceptaTratamientoEn,
        avisos: { push: true, correo: true, whatsapp: true },
        borradoSolicitadoEn: null,
      };
      this.clientes.push(cliente);
      if (datos.telefonoBusqueda) this.celulares.add(datos.telefonoBusqueda);
      return Promise.resolve(cliente);
    },
    actualizar: () => Promise.reject(new Error('no se usa')),
    idConTelefono: () => Promise.resolve(null),
    idConEmail: (email) => {
      const cliente = this.clientes.find((c) => c.email === email);
      if (cliente) return Promise.resolve(cliente.id);
      return Promise.resolve(this.personal.has(email) ? 'OTRO_USUARIO' : null);
    },
    cambiarAvisos: () => Promise.reject(new Error('no se usa')),
    solicitarBorrado: () => Promise.reject(new Error('no se usa')),
  };

  private readonly repoMotos: MotoRepositorio = {
    buscarPorId: (id) => Promise.resolve(this.motos.find((m) => m.id === id) ?? null),
    listarPorCliente: (clienteId) =>
      Promise.resolve(this.motos.filter((m) => m.clienteId === clienteId)),
    existePlaca: (placa) => Promise.resolve(this.motos.some((m) => m.placa === placa)),
    buscarPorPlaca: (placa) => {
      const moto = this.motos.find((m) => m.placa === placa);
      return Promise.resolve(moto ? { ...moto, cliente: 'x' } : null);
    },
    crear: (datos) => {
      const dueno = this.clientes.find((c) => c.id === datos.clienteId);
      const moto: MotoVista = {
        ...datos,
        id: this.nuevoId(),
        propietarioId: dueno?.usuarioId ?? '',
      };
      this.motos.push(moto);
      return Promise.resolve(moto);
    },
    actualizar: () => Promise.reject(new Error('no se usa')),
    tieneHistorial: () => Promise.resolve(false),
    eliminar: () => Promise.resolve(),
    cambiarDueno: () => Promise.reject(new Error('no se usa')),
  };

  private readonly repoEnlaces: EnlacesMoto = {
    guardarEnlace: (motoId, token) => {
      this.tokens.set(motoId, token);
      return Promise.resolve();
    },
    vistaPorToken: (): Promise<VistaPublicaMoto | null> => Promise.resolve(null),
  };

  armar(): AltaInvitado {
    const reloj = { ahora: () => AHORA };
    const cifrador = {
      cifrar: (t: string) => `cifrado(${t})`,
      descifrar: (t: string) => t,
      huellaTelefono: (t: string) => `huella(${t.replace(/\D/g, '').slice(-10)})`,
    };
    const auditoria = {
      registrar: (e: { accion: string; usuarioId: string | null }) => {
        this.auditoria.push({ accion: e.accion, usuarioId: e.usuarioId });
        return Promise.resolve();
      },
    };
    const atendidos = { atendidos: () => Promise.resolve(this.vehiculos) };
    return new AltaInvitado(
      this.repoClientes,
      this.repoMotos,
      cifrador,
      reloj,
      auditoria,
      atendidos,
      new RegistrarMoto(this.repoMotos, this.repoClientes, reloj, atendidos),
      new EnlaceMoto(this.repoEnlaces, auditoria, reloj, new ObtenerMoto(this.repoMotos)),
    );
  }
}

const entrada = (extra: Partial<EntradaAltaInvitado> = {}): EntradaAltaInvitado => ({
  tallerId: TALLER,
  nombre: ' Ana Pérez ',
  email: 'Ana@Correo.example',
  placa: 'abc12d',
  marca: 'Kuntur',
  modelo: 'KMAX',
  anio: null,
  cilindraje: 155,
  kmActual: 12000,
  ...extra,
});

describe('AltaInvitado', () => {
  it('crea la ficha con la fecha del aviso de privacidad, la moto y su enlace', async () => {
    const mundo = new Mundo();

    const r = await mundo.armar().ejecutar(entrada());

    expect(r).toMatchObject({
      ok: true,
      value: { motoNueva: true, actor: { rol: 'CLIENTE', tallerId: TALLER } },
    });
    expect(mundo.clientes).toMatchObject([
      { email: 'ana@correo.example', nombre: 'Ana Pérez', aceptaTratamientoEn: AHORA },
    ]);
    expect(mundo.motos.map((m) => m.placa)).toEqual(['ABC12D']);
    const token = r.ok ? r.value.token : '';
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(mundo.auditoria).toMatchObject([
      { accion: 'CLIENTE_CREADO_INVITADO' },
      { accion: 'ENLACE_MOTO_GENERADO' },
    ]);
  });

  it('no crea nada si la placa o los datos de la moto no valen', async () => {
    const mundo = new Mundo();

    const cilindraje = await mundo.armar().ejecutar(entrada({ cilindraje: 10 }));
    const placa = await mundo.armar().ejecutar(entrada({ placa: 'AB1234' }));

    expect(cilindraje).toEqual({ ok: false, error: 'CILINDRAJE_INVALIDO' });
    expect(placa).toEqual({ ok: false, error: 'PLACA_INVALIDA' });
    expect(mundo.clientes).toHaveLength(0);
  });

  it('un taller de motos no crea la ficha de quien pide cita para un carro', async () => {
    const mundo = new Mundo();
    mundo.vehiculos = 'MOTOS';

    const r = await mundo.armar().ejecutar(entrada({ placa: 'ABC123', cilindraje: 1598 }));

    expect(r).toEqual({ ok: false, error: 'TIPO_NO_ATENDIDO' });
    expect(mundo.clientes).toHaveLength(0);
  });

  it('un vehículo ya registrado sigue reservando aunque el taller cambie lo que atiende', async () => {
    const mundo = new Mundo();
    const carro = entrada({ placa: 'ABC123', cilindraje: 1598 });
    await mundo.armar().ejecutar(carro);
    mundo.vehiculos = 'MOTOS';

    expect(await mundo.armar().ejecutar(carro)).toMatchObject({ ok: true });
  });

  it('un correo que ya es cliente reutiliza la ficha y la moto, con un enlace nuevo', async () => {
    const mundo = new Mundo();
    const primera = await mundo.armar().ejecutar(entrada());

    const segunda = await mundo.armar().ejecutar(entrada({ nombre: 'Otro' }));

    expect(mundo.clientes).toHaveLength(1);
    expect(mundo.clientes[0]?.nombre).toBe('Ana Pérez');
    expect(mundo.motos).toHaveLength(1);
    expect(segunda).toMatchObject({ ok: true, value: { motoNueva: false } });
    expect(segunda.ok && primera.ok && segunda.value.token).not.toBe(
      primera.ok && primera.value.token,
    );
  });

  it('un correo que ya es cliente suma la moto nueva a la misma ficha', async () => {
    const mundo = new Mundo();
    await mundo.armar().ejecutar(entrada());

    const r = await mundo.armar().ejecutar(entrada({ placa: 'BBB22B' }));

    expect(r).toMatchObject({ ok: true, value: { motoNueva: true } });
    expect(mundo.clientes).toHaveLength(1);
    expect(mundo.motos.map((m) => m.placa)).toEqual(['ABC12D', 'BBB22B']);
  });

  it('la placa de otro cliente se rechaza sin crear al cliente nuevo', async () => {
    const mundo = new Mundo();
    await mundo.armar().ejecutar(entrada());

    const r = await mundo.armar().ejecutar(entrada({ email: 'beto@correo.example' }));

    expect(r).toEqual({ ok: false, error: 'PLACA_DUPLICADA' });
    expect(mundo.clientes.map((c) => c.email)).toEqual(['ana@correo.example']);
  });

  it('el correo del personal no sirve para reservar sin entrar', async () => {
    const mundo = new Mundo();
    mundo.personal.add('admin@taller.example');

    const r = await mundo.armar().ejecutar(entrada({ email: 'admin@taller.example' }));

    expect(r).toEqual({ ok: false, error: 'CORREO_NO_DISPONIBLE' });
    expect(mundo.clientes).toHaveLength(0);
  });

  it('guarda el celular cifrado, y uno repetido no se guarda ni se avisa', async () => {
    const mundo = new Mundo();
    await mundo.armar().ejecutar(entrada({ telefono: '3001234567' }));

    const r = await mundo
      .armar()
      .ejecutar(entrada({ email: 'beto@correo.example', placa: 'BBB22B', telefono: '3001234567' }));

    expect(r.ok).toBe(true);
    expect(mundo.clientes.map((c) => c.telefonoCifrado)).toEqual(['cifrado(3001234567)', null]);
  });
});
