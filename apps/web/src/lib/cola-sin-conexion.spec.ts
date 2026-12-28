import { describe, expect, it, vi } from 'vitest';
import { ErrorApi } from './api';
import {
  almacenEnMemoria,
  encolar,
  esFallaDeRed,
  guardarCuerpo,
  type Pendiente,
  recuperarCuerpo,
  vaciarCola,
} from './cola-sin-conexion';

const MECANICO = '11111111-1111-4111-8111-111111111111';
const OTRO = '22222222-2222-4222-8222-222222222222';
const orden = (n: number) => `0000000${n}-0000-4000-8000-000000000000`;

const transicion = (n: number, usuarioId = MECANICO) => ({
  usuarioId,
  descripcion: `Orden ${n}: Empezar diagnóstico`,
  ruta: `/ordenes/${orden(n)}/transiciones`,
  metodo: 'POST' as const,
  cuerpo: guardarCuerpo({ accion: 'DIAGNOSTICAR', version: 1 }),
});

describe('esFallaDeRed', () => {
  it('reconoce la red caída y la API que no contesta', () => {
    expect(esFallaDeRed(new TypeError('Failed to fetch'))).toBe(true);
    expect(esFallaDeRed(new ErrorApi(502, 'La API no responde'))).toBe(true);
  });

  it('no confunde un rechazo de la API con falta de red', () => {
    expect(esFallaDeRed(new ErrorApi(409, 'Versión desactualizada'))).toBe(false);
    expect(esFallaDeRed(new Error('otro'))).toBe(false);
  });
});

describe('cuerpo guardado', () => {
  it('conserva los campos y los archivos de un formulario', () => {
    const formulario = new FormData();
    formulario.append('datos', '{"km":1}');
    formulario.append('foto_0', new File(['x'], 'llanta.jpg', { type: 'image/jpeg' }));

    const recuperado = recuperarCuerpo(guardarCuerpo(formulario)) as FormData;

    expect(recuperado.get('datos')).toBe('{"km":1}');
    expect((recuperado.get('foto_0') as File).name).toBe('llanta.jpg');
  });

  it('devuelve el JSON tal cual', () => {
    expect(recuperarCuerpo(guardarCuerpo({ a: 1 }))).toEqual({ a: 1 });
  });
});

describe('vaciarCola', () => {
  it('envía en orden y vacía la cola', async () => {
    const almacen = almacenEnMemoria();
    await encolar(almacen, transicion(1));
    await encolar(almacen, transicion(2));
    const enviadas: string[] = [];

    const resultado = await vaciarCola(almacen, MECANICO, async (p) => {
      enviadas.push(p.ruta);
    });

    expect(resultado).toBe('completa');
    expect(enviadas).toEqual([
      `/ordenes/${orden(1)}/transiciones`,
      `/ordenes/${orden(2)}/transiciones`,
    ]);
    expect(await almacen.listar()).toEqual([]);
  });

  it('se detiene sin perder nada si la red vuelve a fallar', async () => {
    const almacen = almacenEnMemoria();
    await encolar(almacen, transicion(1));
    await encolar(almacen, transicion(2));
    const enviar = vi.fn<(p: Pendiente) => Promise<void>>().mockRejectedValue(new TypeError());

    expect(await vaciarCola(almacen, MECANICO, enviar)).toBe('sin-red');
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(await almacen.listar()).toHaveLength(2);
  });

  it('marca el rechazado con el mensaje de la API y sigue con el resto', async () => {
    const almacen = almacenEnMemoria();
    await encolar(almacen, transicion(1));
    await encolar(almacen, transicion(2));
    const enviar = vi
      .fn<(p: Pendiente) => Promise<void>>()
      .mockRejectedValueOnce(new ErrorApi(409, 'La orden cambió mientras tanto'))
      .mockResolvedValueOnce();

    expect(await vaciarCola(almacen, MECANICO, enviar)).toBe('completa');
    const [rechazado, ...resto] = await almacen.listar();
    expect(rechazado?.error).toBe('La orden cambió mientras tanto');
    expect(resto).toEqual([]);

    await vaciarCola(almacen, MECANICO, enviar);
    expect(enviar).toHaveBeenCalledTimes(2);
  });

  it('no reenvía con la sesión de otra persona lo que dejó alguien más', async () => {
    const almacen = almacenEnMemoria();
    await encolar(almacen, transicion(1, OTRO));
    const enviar = vi.fn<(p: Pendiente) => Promise<void>>().mockResolvedValue();

    await vaciarCola(almacen, MECANICO, enviar);

    expect(enviar).not.toHaveBeenCalled();
    expect(await almacen.listar()).toHaveLength(1);
  });

  it('acepta cotizaciones con fotos', async () => {
    const almacen = almacenEnMemoria();
    await encolar(almacen, { ...transicion(1), ruta: `/ordenes/${orden(1)}/propuestas` });
    expect(await almacen.listar()).toHaveLength(1);
  });

  it('no acepta en la cola rutas distintas a recepción, transiciones y cotizaciones', async () => {
    await expect(
      encolar(almacenEnMemoria(), { ...transicion(1), ruta: '/usuarios/1/rol' }),
    ).rejects.toThrow();
  });
});
