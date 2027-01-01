import { describe, expect, it } from 'vitest';
import {
  datosRapidos,
  enlaceDeFuente,
  esDeCorrea,
  esDeUnManual,
  llantasDeCarro,
  llantasDeFicha,
  llevaKit,
  nombreCorto,
  numeroYUnidad,
  partirValor,
  principales,
  textoPagina,
  trabajosDeRevision,
} from './vista';

const fuente = { archivo: 'NB190R.pdf', pagina: 8 };
const d = (grupo: string, nombre: string, valor: string, nota?: string) => ({
  grupo,
  nombre,
  valor,
  fuente,
  ...(nota && { nota }),
});

describe('valores en grande', () => {
  it('separa la aclaración entre paréntesis del final', () => {
    expect(partirValor('29 PSI (200 kPa)')).toEqual({ principal: '29 PSI', detalle: '200 kPa' });
  });
  it('no parte un valor con paréntesis en la mitad', () => {
    const valor = '2.75-18 (S-51) o 2.50-18 en las demás';
    expect(partirValor(valor)).toEqual({ principal: valor });
  });
  it('separa la unidad solo cuando el valor es una cifra o un rango', () => {
    expect(numeroYUnidad('16 N·m')).toEqual({ numero: '16', unidad: 'N·m' });
    expect(numeroYUnidad('0,06 - 0,10 mm')).toEqual({ numero: '0,06 - 0,10', unidad: 'mm' });
    expect(numeroYUnidad('SAE 10W-30')).toEqual({ numero: 'SAE 10W-30' });
    expect(numeroYUnidad('30 N·m, aflojar, 12 N·m y girar 115 - 125°')).toEqual({
      numero: '30 N·m, aflojar, 12 N·m y girar 115 - 125°',
    });
  });
});

describe('datos principales de un grupo', () => {
  it('pone primero la capacidad del cambio y la viscosidad, sin perder los demás', () => {
    const datos = [
      d('Aceite de motor', 'Capacidad al desarmar (total)', '1,2 L'),
      d('Aceite de motor', 'Viscosidad', 'SAE 10W-30'),
      d('Aceite de motor', 'Capacidad en cambio', '1,0 L'),
    ];
    const { grandes, resto } = principales('Aceite de motor', datos);
    expect(grandes.map((x) => x.nombre)).toEqual(['Capacidad en cambio', 'Viscosidad']);
    expect(resto.map((x) => x.nombre)).toEqual(['Capacidad al desarmar (total)']);
  });
  it('no toma la capacidad al desarmar como la del cambio', () => {
    const datos = [d('Aceite de motor', 'Capacidad al desarmar', '1,3 L')];
    expect(principales('Aceite de motor', datos)).toEqual({ grandes: [], resto: datos });
  });
  it('deja en el resto las dos lecturas cuando el manual da dos capacidades de cambio', () => {
    const datos = [
      d('Aceite de motor', 'Capacidad en cambio con filtro secundario', '1,4 L'),
      d('Aceite de motor', 'Capacidad en cambio sin cambiar el filtro secundario', '1,3 L'),
    ];
    const { grandes, resto } = principales('Aceite de motor', datos);
    expect([...grandes, ...resto]).toHaveLength(2);
  });
});

describe('dibujo de las llantas', () => {
  const completas = [
    d('Llantas', 'Medida delantera', '110/70R17'),
    d('Llantas', 'Medida trasera', '140/70R17'),
    d('Llantas', 'Presión delantera', '29 PSI (200 kPa)'),
    d('Llantas', 'Presión trasera (solo conductor)', '29 PSI'),
    d('Llantas', 'Presión trasera (con parrillero)', '33 PSI', '225 kPa'),
  ];
  it('ubica medida y presión en cada llanta', () => {
    expect(llantasDeFicha(completas)).toEqual({
      delantera: { medida: '110/70R17', presion: { numero: '29', unidad: 'PSI' } },
      trasera: {
        medida: '140/70R17',
        presion: { numero: '29', unidad: 'PSI' },
        conParrillero: '33 PSI',
      },
      aclaraciones: ['Presión delantera: 200 kPa', 'Presión trasera (con parrillero): 225 kPa'],
      resto: [],
    });
  });
  it('reconoce los nombres cortos y sin tilde de otros manuales', () => {
    const llantas = llantasDeFicha([
      d('Llantas', 'Delantera', '90/90-19'),
      d('Llantas', 'Trasera (medida)', '110/90-17'),
      d('Llantas', 'Presion delantera', '225 kPa'),
      d('Llantas', 'Presion trasera', '225 kPa'),
    ]);
    expect(llantas?.trasera).toEqual({
      medida: '110/90-17',
      presion: { numero: '225', unidad: 'kPa' },
    });
  });
  it('no dibuja si falta una presión, viene junta o hay dos medidas posibles', () => {
    expect(llantasDeFicha(completas.slice(0, 3))).toBeNull();
    expect(
      llantasDeFicha([d('Llantas', 'Presión trasera (sola / con pasajero)', '28 psi / 32 psi')]),
    ).toBeNull();
    expect(llantasDeFicha([...completas, d('Llantas', 'Medida trasera', '130/70-17')])).toBeNull();
  });
  it('conserva los datos que no caben en el dibujo', () => {
    const extra = d('Llantas', 'Profundidad mínima', '1,6 mm');
    expect(llantasDeFicha([...completas, extra])?.resto).toEqual([extra]);
  });
});

describe('trabajos de una revisión', () => {
  const t = (tarea: string, nota?: string) => ({
    cadaKm: 8000,
    tarea,
    fuente,
    ...(nota && { nota }),
  });
  it('agrupa por lo que hay que hacer y omite los grupos vacíos', () => {
    const grupos = trabajosDeRevision([
      t('Ralentí: inspeccionar'),
      t('Aceite de motor: cambiar'),
      t('Holgura de válvulas: inspeccionar y ajustar'),
      t('Reemplazar bujía'),
    ]);
    expect(grupos).toEqual([
      {
        titulo: 'Se cambia',
        trabajos: [{ texto: 'Aceite de motor' }, { texto: 'Reemplazar bujía' }],
      },
      { titulo: 'Se ajusta', trabajos: [{ texto: 'Holgura de válvulas' }] },
      { titulo: 'Se revisa', trabajos: [{ texto: 'Ralentí' }] },
    ]);
  });
  it('el primer cambio de aceite es un cambio', () => {
    const [grupo] = trabajosDeRevision([t('Primer cambio de aceite y filtro (500-750 km)')]);
    expect(grupo?.titulo).toBe('Se cambia');
  });
  it('dice la acción completa cuando el título del grupo no alcanza', () => {
    const [grupo] = trabajosDeRevision([t('Cadena: limpiar, lubricar y ajustar', 'Cada lavado')]);
    expect(grupo).toEqual({
      titulo: 'Se ajusta',
      trabajos: [{ texto: 'Cadena (limpiar, lubricar y ajustar)', nota: 'Cada lavado' }],
    });
  });
});

describe('transmisión', () => {
  const ficha = (valor: string) => ({
    tipo: 'MOTO' as const,
    marca: 'Nativa',
    modelo: 'X',
    variantes: [],
    datos: [d('Transmisión y cadena', 'Tipo', valor)],
    torques: [],
    mantenimiento: [],
  });
  it('un scooter de correa no lleva kit de arrastre', () => {
    expect(esDeCorrea(ficha('Automática CVT'))).toBe(true);
    expect(esDeCorrea(ficha('Aceite de transmisión final 180 cc'))).toBe(true);
    expect(esDeCorrea(ficha('Cadena 428H'))).toBe(false);
    expect(esDeCorrea(ficha('Aceite de transmisión 650 ml, cadena 428'))).toBe(false);
  });
  it('la cadena de la leva es del motor, no de la transmisión', () => {
    const mantenimiento = ['Transmisión CVT (correa)', 'Cadena de la leva'].map((tarea) => ({
      cadaKm: 5000,
      tarea: `${tarea}: inspeccionar`,
      fuente,
    }));
    expect(esDeCorrea({ ...ficha('Aceite 180 cc'), mantenimiento })).toBe(true);
  });
  it('si la ficha trae kit de arrastre, manda el kit', () => {
    const kitArrastre = {
      paso: '428',
      eslabones: 110,
      pinon: 14,
      corona: 40,
      fuente: null,
      referenciasReforzada: [],
      corregidoPorTaller: true,
    };
    expect(esDeCorrea({ ...ficha('Correa'), kitArrastre })).toBe(false);
  });
});

describe('nombre corto', () => {
  it('quita la aclaración de la calibración y deja las que cambian el dato', () => {
    expect(nombreCorto('Calibración (distancia entre electrodos)')).toBe('Calibración');
    expect(nombreCorto('Presión trasera (solo conductor)')).toBe(
      'Presión trasera (solo conductor)',
    );
  });
});

describe('origen del dato', () => {
  it('con un solo manual basta la página; con varios dice cuál', () => {
    expect(textoPagina(fuente, true)).toBe('pág. 8');
    expect(textoPagina(fuente, false)).toBe('NB190R, pág. 8');
    expect(textoPagina({ url: 'https://www.vento.com.co/300' }, true)).toBe('vento.com.co');
  });
});

describe('lo más consultado, para la orden', () => {
  it('junta aceite, bujía, válvulas y presiones en ese orden', () => {
    const rapidos = datosRapidos([
      d('Llantas', 'Presión delantera', '29 PSI'),
      d('Motor', 'Cilindrada', '184 cc'),
      d('Bujía', 'Referencia', 'CHISPAX C8-DEMO'),
      d('Aceite de motor', 'Capacidad en cambio', '1,0 L'),
    ]);
    expect(rapidos.map((x) => x.valor)).toEqual(['1,0 L', 'CHISPAX C8-DEMO', '29 PSI']);
  });
});

describe('ficha de un carro', () => {
  const manual = { url: 'https://www.mareva.example/mareva-2.pdf', pagina: 430 };
  const ficha = (tipo: 'MOTO' | 'CARRO') => ({
    tipo,
    marca: 'Mareva',
    modelo: '2 1.5 Skyactiv',
    variantes: ['Mareva 2'],
    datos: [d('Llantas', 'Medida', '185/65R15'), d('Bujía', 'Luz', '0,8 mm')],
    torques: [{ pieza: 'Tuercas de rueda', valor: '108 a 147 N·m', fuente: manual }],
    mantenimiento: [],
  });
  it('no ofrece piñón ni corona', () => {
    expect(llevaKit(ficha('CARRO'))).toBe(false);
    expect(llevaKit(ficha('MOTO'))).toBe(true);
  });
  it('pone el torque de rueda junto a las llantas', () => {
    expect(llantasDeCarro(ficha('CARRO')).map((x) => x.nombre)).toEqual([
      'Medida',
      'Tuercas de rueda',
    ]);
  });
  it('abre el PDF de la marca en su página y la dice', () => {
    expect(enlaceDeFuente(manual)).toBe('https://www.mareva.example/mareva-2.pdf#page=430');
    expect(enlaceDeFuente({ url: manual.url })).toBe(manual.url);
    expect(textoPagina(manual, false)).toBe('mareva.example, pág. 430');
  });
  it('dos documentos del mismo sitio no son un solo manual', () => {
    const otra = { ...manual, url: 'https://www.mareva.example/garantia.pdf' };
    const datos = [
      { ...d('Bujía', 'Luz', '0,8 mm'), fuente: manual },
      { ...d('Bujía', 'Cambio', '120.000 km'), fuente: otra },
    ];
    expect(esDeUnManual({ ...ficha('CARRO'), datos })).toBe(false);
    expect(esDeUnManual({ ...ficha('CARRO'), datos: [] })).toBe(true);
  });
});
