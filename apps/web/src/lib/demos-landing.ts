export interface Demo {
  /** Nombre del .mp4 y del .webp en public/demos. Se graban con apps/e2e/demos. */
  readonly archivo: string;
  readonly titulo: string;
  readonly texto: string;
  readonly pasos: readonly string[];
}

export const DEMO_PORTADA: Demo = {
  archivo: 'aprobacion',
  titulo: 'Tu cliente aprueba un repuesto',
  texto: 'Abre el enlace, ve la foto y el precio, y decide.',
  pasos: [],
};

/** En el orden en que pasa el trabajo por el taller. */
export const DEMOS: readonly Demo[] = [
  {
    archivo: 'cotizacion',
    titulo: 'Cotiza',
    texto: 'El cliente acepta el precio antes de llevarte el vehículo.',
    pasos: [
      'Busca la placa y agrega mano de obra o repuestos.',
      'Manda la cotización por correo, WhatsApp o enlace.',
      'Cuando la acepta, la conviertes en orden.',
    ],
  },
  {
    archivo: 'recepcion',
    titulo: 'Recibe',
    texto: 'Si reclaman un rayón, tienes la foto y la firma de cuando llegó.',
    pasos: [
      'Anota kilometraje y gasolina.',
      'Toma foto de cada daño que ya traía.',
      'El cliente firma en la pantalla.',
    ],
  },
  {
    archivo: 'diagnostico',
    titulo: 'Diagnostica',
    texto: 'El mecánico manda lo que encontró sin salir de la orden.',
    pasos: [
      'Asigna la orden a un mecánico.',
      'Él cotiza la pieza con foto, precio y motivo.',
      'El cliente recibe la propuesta para decidir.',
    ],
  },
  {
    archivo: 'entrega',
    titulo: 'Cobra y entrega',
    texto: 'El vehículo sale cuando el pago está registrado.',
    pasos: [
      'Registra el saldo en efectivo, tarjeta o transferencia.',
      'El cliente firma que recibió.',
      'Imprime el recibo o déjalo en su enlace.',
    ],
  },
  {
    archivo: 'inventario',
    titulo: 'Controla repuestos',
    texto: 'Ves qué se está acabando antes de quedarte sin la pieza.',
    pasos: [
      'Los repuestos bajo el mínimo quedan marcados.',
      'Cada entrada y salida queda en el kardex.',
      'El pedido sugerido te dice cuánto comprar.',
    ],
  },
  {
    archivo: 'ingresos',
    titulo: 'Revisa el mes',
    texto: 'Sabes cuánto entró y cuánto le debes a cada mecánico.',
    pasos: [
      'Compara mano de obra, repuestos y margen.',
      'Revisa cada pago, su medio y quién lo recibió.',
      'Las comisiones salen calculadas por orden.',
    ],
  },
];
