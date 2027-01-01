'use client';

import { estadoTelegram, type Rol } from '@tallerlab/contracts';
import { RUTA_TELEGRAM } from '@/components/avisos-telegram';
import {
  ArrowLeft,
  BookOpen,
  Banknote,
  BellRing,
  CalendarDays,
  CalendarOff,
  CircleHelp,
  FileText,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  type LucideIcon,
  LogOut,
  Menu,
  Package,
  Rocket,
  Settings,
  Star,
  Timer,
  TrendingUp,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NombreTaller } from '@/components/nombre-taller';
import { cn } from '@/lib/utils';
import { z } from 'zod';
import { useSesion } from '@/lib/sesion';
import { usePrimerosPasos } from '@/lib/use-primeros-pasos';

interface Seccion {
  readonly href: string;
  readonly nombre: string;
  readonly icono: LucideIcon;
  /** Lo que explica el recorrido guiado. */
  readonly ayuda: string;
  /** Pasos en orden, cuando la sección es un flujo. */
  readonly pasos?: readonly string[];
  readonly roles?: readonly Rol[];
}

const EMPEZAR = '/taller/empezar';

const secciones: readonly Seccion[] = [
  {
    href: EMPEZAR,
    nombre: 'Empezar',
    icono: Rocket,
    ayuda:
      'Lo que falta para dejar listo tu taller. Cada paso se marca solo cuando lo haces y la lista desaparece al terminar.',
    roles: ['ADMIN'],
  },
  {
    href: '/taller',
    nombre: 'Órdenes',
    icono: ClipboardList,
    ayuda:
      'Los vehículos que están en el taller, por etapa. Abre uno para ver el detalle y avanzarlo.',
    pasos: [
      'Al cotizar un repuesto, Buscar en el catálogo de partes muestra las piezas del modelo por sistema (motor, frenos...). Usar llena la cotización, y si el taller tiene la pieza, trae el precio del inventario.',
      'El admin abre la orden y elige el mecánico en Mecánico. Se puede cambiar o dejar sin asignar.',
      'Cada mecánico ve aquí solo las órdenes que le asignaron.',
      'Para un repuesto que el cliente debe pagar antes, marca Pedir pago anticipado al cotizarlo. Cuando el cliente lo aprueba, paga con el QR del enlace y sube el comprobante. En la orden, mostrador toca Ver comprobante, revisa en el banco y toca Confirmar pago. También puede rechazar el comprobante o cancelar el repuesto.',
      'Al cobrar se ve el total, lo que ya pagó el cliente (anticipos) y el saldo. Se cobra solo el saldo, por transferencia (Bre-B), tarjeta o efectivo. La transferencia pide el comprobante del cliente. Si el saldo es cero, toca Marcar pagada. Si pagó de más, sale A favor del cliente: esa plata se devuelve en mostrador y se deja constancia con Registrar devolución (valor, medio y nota). Las devoluciones restan de la caja del día. Sin pago registrado no se entrega el vehículo.',
      'Si se cae el internet, sigue trabajando: los cambios de estado, las recepciones y las cotizaciones con sus fotos quedan guardados en la tablet y se envían solos cuando vuelve la red. Arriba ves cuántos faltan.',
    ],
  },
  {
    href: '/taller/recepcion',
    nombre: 'Recepción',
    icono: Wrench,
    ayuda: 'Aquí entra cada vehículo al taller, con o sin reserva.',
    pasos: [
      'Al registrar un vehículo, escribe la marca y elige el modelo de la lista: el motor y el cilindraje se llenan solos. Si el modelo no está, escríbelo y la próxima vez ya aparece.',
      'Escribe la placa y toca Buscar.',
      'Si el vehículo no está registrado, llena ahí mismo sus datos y los del dueño (nombre y celular).',
      'Escoge el servicio, revisa el estado del vehículo y pide la firma.',
      'En ¿Cómo va a pagar? anota si el cliente piensa pagar en efectivo o por transferencia. Si deja plata, escribe el Anticipo y su medio: se descuenta del saldo al cobrar.',
      'Una reserva de Revisión es de un cliente que deja el vehículo para que el mecánico decida: entra como falla, con lo que él escribió, y se cotiza después del diagnóstico.',
      'Para mandarle el enlace al cliente, ve a Clientes y abre su ficha.',
    ],
    roles: ['ADMIN', 'RECEPCION'],
  },
  {
    href: '/taller/cotizaciones',
    nombre: 'Cotizaciones',
    icono: FileText,
    ayuda:
      'Prepara una cotización, envía el enlace y convierte la cotización aceptada en una orden al recibir el vehículo.',
    roles: ['ADMIN', 'RECEPCION'],
  },
  {
    href: '/taller/entregadas',
    nombre: 'Entregadas',
    icono: ClipboardCheck,
    ayuda:
      'El historial de vehículos que ya salieron del taller. Busca por placa o por fechas y abre uno para ver su orden completa.',
    roles: ['ADMIN', 'RECEPCION'],
  },
  {
    href: '/taller/dias-cerrados',
    nombre: 'Días cerrados',
    icono: CalendarOff,
    ayuda:
      'Domingos y festivos de Colombia se cierran solos, también Semana Santa y los que se corren al lunes. Aquí cierras otros días, como vacaciones, y ningún cliente puede reservar ese día.',
    roles: ['ADMIN', 'RECEPCION', 'MECANICO'],
  },
  {
    href: '/taller/reservas',
    nombre: 'Reservas',
    icono: CalendarDays,
    ayuda:
      'El calendario de turnos agendados por día y por bahía. Agendar y cancelar lo hacen recepción y el admin.',
  },
  {
    href: '/taller/inventario',
    nombre: 'Inventario',
    icono: Package,
    ayuda:
      'Repuestos y existencias. Recepción registra las entradas de compra y el admin los ajustes; el mecánico consulta si hay stock.',
    pasos: [
      'Para subir todo el inventario de una vez: Descargar plantilla.',
      'Llénala en Excel (código, nombre y precio de venta son obligatorios) y guárdala como CSV.',
      'Toca Subir archivo, revisa el resumen y toca Guardar en el inventario.',
      'Para un repuesto suelto: en Nuevo repuesto toca el ícono de código de barras y apunta la cámara a la caja. Si escaneas arriba un código que no existe, también queda listo para crearlo.',
    ],
  },
  {
    href: '/taller/fichas',
    nombre: 'Fichas técnicas',
    icono: BookOpen,
    ayuda:
      'Aceite, bujía, válvulas, llantas, torques y mantenimiento por kilometraje de los modelos que más entran, con la página del manual de donde sale cada dato.',
    pasos: [
      'Escribe el modelo, por ejemplo NS 200 o QTR 125, y tócalo.',
      'Dentro de una orden también aparece, plegada, la ficha del modelo de ese vehículo.',
      'Kit de arrastre: muestra el original, la cadena reforzada del mismo paso y cuánto cambia la velocidad con otro piñón o corona. Si la orden habla de cadena, piñón o corona, sale arriba solo. Con Corregir el kit completas lo que falte.',
    ],
  },
  {
    href: '/taller/clientes',
    nombre: 'Clientes',
    icono: Users,
    ayuda: 'Busca por nombre, placa o celular. Para un cliente nuevo:',
    pasos: [
      'Toca Registrar cliente: nombre y celular. El correo es opcional.',
      'En su ficha, toca Agregar vehículo y llena placa, marca, modelo y kilometraje.',
      'En el vehículo pulsa Generar enlace nuevo. Cópialo o envíalo por WhatsApp: con él ve cómo va su vehículo sin registrarse (vale 90 días y el anterior deja de funcionar).',
      'Si algo quedó mal escrito, usa Corregir datos o Editar datos.',
    ],
    roles: ['ADMIN', 'RECEPCION'],
  },
  {
    href: '/taller/caja',
    nombre: 'Caja diaria',
    icono: Banknote,
    ayuda:
      'Abre la caja con la base de efectivo, registra egresos y compara lo esperado con lo contado al cerrar.',
    roles: ['ADMIN', 'RECEPCION'],
  },
  {
    href: '/taller/ingresos',
    nombre: 'Ingresos',
    icono: TrendingUp,
    ayuda:
      'Lo cobrado por día en las órdenes entregadas, con la calificación promedio de cada mecánico según las encuestas que respondieron los clientes. Se puede descargar en CSV.',
    pasos: [
      'Caja muestra la plata que entró en el rango, por medio de pago: cada anticipo cuenta el día que llegó, aunque el vehículo salga otro día.',
      'Debajo está cada movimiento con fecha, orden, concepto, medio, valor y quién lo registró. Con esa lista cuadras la caja.',
    ],
    roles: ['ADMIN'],
  },
  {
    href: '/taller/calificaciones',
    nombre: 'Calificaciones',
    icono: Star,
    ayuda:
      'Lo que opinan los clientes. Al entregar el vehículo reciben un enlace para calificar de 1 a 5, que sirve una vez y vence a los 30 días. Aquí ves el promedio del taller, el de cada mecánico y los comentarios.',
    roles: ['ADMIN'],
  },
  {
    href: '/taller/tiempos',
    nombre: 'Tiempos',
    icono: Timer,
    ayuda:
      'Cuánto dura en promedio cada etapa, en el mes y en total, del taller o de cada mecánico.',
    pasos: [
      'En Órdenes sale Demorada cuando un vehículo lleva en su etapa más del doble del promedio.',
      'En la orden, mostrador ve una fecha de entrega sugerida para darle al cliente. Las dos ayudas empiezan con 5 órdenes que ya pasaron por la etapa.',
    ],
    roles: ['ADMIN'],
  },
  {
    href: '/taller/comisiones',
    nombre: 'Comisiones',
    icono: Banknote,
    ayuda:
      'Consulta y exporta las comisiones del mes. Administración puede configurar las tarifas y liquidar meses terminados.',
    roles: ['ADMIN', 'MECANICO'],
  },
  {
    href: '/taller/avisos',
    nombre: 'Avisos',
    icono: BellRing,
    ayuda: 'Activa o desactiva tus avisos por Telegram.',
    roles: ['ADMIN', 'MECANICO', 'RECEPCION'],
  },
  {
    href: '/taller/configuracion',
    nombre: 'Configuración',
    icono: Settings,
    ayuda:
      'Horario del taller, bahías, paquetes de servicio, personal y datos de pago. El mecánico ve solo paquetes y horario.',
    pasos: [
      'En Personal agregas a cada mecánico o persona de recepción con su nombre y correo.',
      'A esa persona le llega un correo para poner su contraseña. Si se le olvida, la recupera con "¿Olvidaste tu contraseña?" al entrar.',
      'Con Quitar acceso, quien ya no trabaja en el taller no vuelve a entrar.',
      'Hacer administrador le da acceso a todo, también a Personal. No tiene reversa.',
    ],
    roles: ['ADMIN', 'MECANICO'],
  },
  {
    href: '/taller/suscripcion',
    nombre: 'Suscripción',
    icono: CreditCard,
    ayuda: 'Administra la tarjeta y activa o renueva el plan mensual del taller.',
    roles: ['ADMIN'],
  },
];

const activa = (ruta: string, href: string) =>
  href === '/taller' ? ruta === href : ruta === href || ruta.startsWith(`${href}/`);

interface Recorrido {
  readonly paso: number | null;
  readonly total: number;
  ir(paso: number): void;
  terminar(): void;
  empezar(): void;
}

/** Separación entre la barra lateral y la nota flotante, y margen con el borde de la ventana. */
const SEPARACION_NOTA_PX = 12;

/**
 * En la barra lateral del computador la nota no cabe: flota a la derecha de la
 * sección. Se ubica con estilos directos para no re-renderizar al medir.
 */
function useNotaFlotante(flotante: boolean, paso: number | null) {
  const nota = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = nota.current;
    const ancla = el?.parentElement;
    if (!flotante || !el || !ancla) return;
    const ubicar = () => {
      const r = ancla.getBoundingClientRect();
      const maximo = window.innerHeight - el.offsetHeight - SEPARACION_NOTA_PX;
      el.style.top = `${Math.max(SEPARACION_NOTA_PX, Math.min(r.top, maximo))}px`;
      el.style.left = `${r.right + SEPARACION_NOTA_PX}px`;
      el.style.setProperty(
        '--flecha',
        `${r.top + r.height / 2 - el.getBoundingClientRect().top}px`,
      );
    };
    ubicar();
    window.addEventListener('resize', ubicar);
    return () => window.removeEventListener('resize', ubicar);
  }, [flotante, paso]);
  return nota;
}

interface NotaProps {
  readonly seccion: Seccion;
  readonly recorrido: Recorrido;
  readonly flotante: boolean;
}

function NotaRecorrido({ seccion, recorrido, flotante }: NotaProps) {
  const paso = recorrido.paso ?? 0;
  const ultimo = paso === recorrido.total - 1;
  const nota = useNotaFlotante(flotante, recorrido.paso);
  return (
    <div
      ref={nota}
      role="dialog"
      aria-label={`Paso ${paso + 1} de ${recorrido.total}: ${seccion.nombre}`}
      className={cn(
        'flex flex-col gap-3 rounded-md bg-white p-4 text-sm text-slate-900 shadow-xl',
        flotante
          ? 'fixed z-40 max-h-[calc(100dvh-1.5rem)] w-80 before:absolute before:top-[var(--flecha,1.5rem)] before:-left-2 before:size-4 before:-translate-y-1/2 before:rotate-45 before:bg-white'
          : 'mt-2',
      )}
    >
      <p className="text-xs font-medium text-slate-500">
        Paso {paso + 1} de {recorrido.total}
      </p>
      {/* Con una ayuda larga se desplaza el texto: los botones quedan siempre a la vista. */}
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
        <p className="leading-relaxed">{seccion.ayuda}</p>
        {seccion.pasos && (
          <ol className="flex list-decimal flex-col gap-1.5 pl-5 leading-relaxed">
            {seccion.pasos.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ol>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={recorrido.terminar}
          className="mr-auto min-h-9 px-1 text-slate-500 underline-offset-2 hover:underline"
        >
          Saltar
        </button>
        {paso > 0 && (
          <button
            type="button"
            onClick={() => recorrido.ir(paso - 1)}
            className="min-h-9 rounded-md px-3 font-medium hover:bg-slate-100"
          >
            Anterior
          </button>
        )}
        <button
          type="button"
          autoFocus
          onClick={() => (ultimo ? recorrido.terminar() : recorrido.ir(paso + 1))}
          className="min-h-9 rounded-md bg-primary px-3 font-medium text-primary-foreground"
        >
          {ultimo ? 'Listo' : 'Siguiente'}
        </button>
      </div>
    </div>
  );
}

interface EnlacesProps {
  readonly visibles: readonly Seccion[];
  readonly ruta: string;
  readonly salir: () => void;
  readonly recorrido: Recorrido;
  /** Barra lateral del computador: la nota flota al lado en vez de ir debajo. */
  readonly flotante?: boolean;
  /** Pendientes por sección (href → cantidad), para el número al lado del nombre. */
  readonly avisos?: Readonly<Record<string, number>>;
}

function Enlaces({
  visibles,
  ruta,
  salir,
  recorrido,
  flotante = false,
  avisos = {},
}: EnlacesProps) {
  const clase =
    'flex min-h-11 items-center gap-3 rounded-md px-3 py-2.5 text-left text-base transition-colors hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-sidebar-ring';
  return (
    <>
      <ul className="flex flex-col gap-1">
        {visibles.map((seccion, i) => {
          const { href, nombre, icono: Icono } = seccion;
          const guiada = recorrido.paso === i;
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={activa(ruta, href) ? 'page' : undefined}
                className={cn(
                  clase,
                  activa(ruta, href) && 'bg-sidebar-accent font-medium text-white',
                  guiada && 'bg-sidebar-accent font-medium text-white ring-2 ring-primary',
                )}
              >
                <Icono aria-hidden className="size-5 shrink-0" />
                {nombre}
                {(avisos[href] ?? 0) > 0 && (
                  <span className="ml-auto rounded-full bg-destructive px-2 text-xs font-semibold text-white">
                    {avisos[href]}
                    <span className="sr-only"> pendientes</span>
                  </span>
                )}
              </Link>
              {guiada && (
                <NotaRecorrido seccion={seccion} recorrido={recorrido} flotante={flotante} />
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-auto flex flex-col gap-1">
        <button type="button" onClick={recorrido.empezar} className={clase}>
          <CircleHelp aria-hidden className="size-5 shrink-0" />
          ¿Cómo funciona?
        </button>
        <button type="button" onClick={salir} className={clase}>
          <LogOut aria-hidden className="size-5 shrink-0" />
          Salir
        </button>
      </div>
    </>
  );
}

/** Solicitudes de borrado sin atender: el admin las ve como número al lado de Clientes. */
function useAvisos(rol: Rol | null, ruta: string): Record<string, number> {
  const { api } = useSesion();
  const [borrados, setBorrados] = useState(0);
  useEffect(() => {
    if (rol !== 'ADMIN') return;
    api('/clientes/solicitudes-borrado', z.array(z.unknown())).then(
      (lista) => setBorrados(lista.length),
      () => setBorrados(0),
    );
  }, [api, rol, ruta]);
  return { '/taller/clientes': rol === 'ADMIN' ? borrados : 0 };
}

/** La sección Avisos solo trae Telegram: sin bot configurado no se muestra. */
function useTelegram(rol: Rol | null): boolean {
  const { api } = useSesion();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!rol) return;
    api(RUTA_TELEGRAM, estadoTelegram).then(
      ({ disponible, vinculado }) => setVisible(disponible || vinculado),
      () => setVisible(false),
    );
  }, [api, rol]);
  return visible;
}

export function NavegacionTaller() {
  const { estado, salir } = useSesion();
  const direccion = usePathname();
  const { pendientes } = usePrimerosPasos();
  // Sin vehículos recibidos, el tablero muestra los primeros pasos.
  const ruta = direccion === '/taller' && pendientes.includes('MOTO') ? EMPEZAR : direccion;
  const rol = estado.tipo === 'activa' ? estado.sesion.usuario.rol : null;
  const panel = useRef<HTMLDialogElement>(null);
  const [paso, setPaso] = useState<number | null>(null);
  // El recorrido se queda con las secciones que había al abrirlo: si "Empezar" o "Avisos"
  // terminan de cargar en la mitad, los pasos no se corren.
  const [guiadas, setGuiadas] = useState<readonly Seccion[]>([]);
  const conTelegram = useTelegram(rol);
  const disponibles = secciones.filter(
    (s) =>
      (!s.roles || (rol && s.roles.includes(rol))) &&
      (s.href !== '/taller/avisos' || conTelegram) &&
      (s.href !== EMPEZAR || pendientes.length > 0),
  );
  const visibles = paso === null ? disponibles : guiadas;
  const avisos = useAvisos(rol, ruta);
  const enOrden = ruta.startsWith('/taller/ordenes/');
  const actual =
    secciones.find((s) => activa(ruta, s.href))?.nombre ?? (enOrden ? 'Orden' : 'Taller');
  const cerrar = () => panel.current?.close();

  // Al cambiar de sección, el panel móvil se cierra solo.
  useEffect(() => {
    panel.current?.close();
  }, [direccion]);

  const esCelular = () => !window.matchMedia('(min-width: 768px)').matches;

  const recorrido: Recorrido = {
    paso,
    total: visibles.length,
    ir: setPaso,
    empezar() {
      if (esCelular()) panel.current?.showModal();
      setGuiadas(disponibles);
      setPaso(0);
    },
    terminar() {
      setPaso(null);
      if (esCelular()) cerrar();
    },
  };

  const props = { visibles, ruta, salir: () => void salir(), recorrido, avisos };

  return (
    <>
      {/* Celular: barra fija con el nombre de la sección y botón de menú. */}
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 bg-sidebar px-2 text-sidebar-foreground md:hidden">
        <button
          type="button"
          aria-label="Abrir menú"
          aria-haspopup="dialog"
          onClick={() => panel.current?.showModal()}
          className="flex size-11 items-center justify-center rounded-md hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-sidebar-ring"
        >
          <Menu aria-hidden className="size-6" />
        </button>
        <span className="truncate font-heading text-lg font-semibold text-white">{actual}</span>
        {enOrden && (
          <Link
            href="/taller"
            className="ml-auto flex min-h-11 items-center gap-2 rounded-md px-3 text-sm hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-sidebar-ring"
          >
            <ArrowLeft aria-hidden className="size-5" />
            Volver a órdenes
          </Link>
        )}
      </header>

      <dialog
        ref={panel}
        aria-label="Menú del taller"
        onClick={(e) => e.target === e.currentTarget && cerrar()}
        onClose={() => paso !== null && recorrido.terminar()}
        className="m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-sidebar p-0 text-sidebar-foreground backdrop:bg-black/50 open:flex md:hidden"
      >
        <nav
          aria-label="Secciones del taller"
          className="flex w-full flex-col gap-4 overflow-y-auto p-3"
        >
          <div className="flex items-center justify-between">
            <Link href="/" className="px-3 py-2 font-heading text-xl font-bold text-white">
              <NombreTaller />
            </Link>
            <button
              type="button"
              aria-label="Cerrar menú"
              onClick={cerrar}
              className="flex size-11 items-center justify-center rounded-md hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-sidebar-ring"
            >
              <X aria-hidden className="size-6" />
            </button>
          </div>
          <Enlaces {...props} />
        </nav>
      </dialog>

      {/* Tablet y computador: barra lateral fija. */}
      <nav
        aria-label="Secciones del taller"
        className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col gap-4 overflow-y-auto bg-sidebar p-3 text-sidebar-foreground md:flex"
      >
        <Link href="/" className="px-3 py-2 font-heading text-xl font-bold text-white">
          <NombreTaller />
        </Link>
        <Enlaces {...props} flotante />
      </nav>
    </>
  );
}
