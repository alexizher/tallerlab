import type { Metadata } from 'next';
import { CalendarioReservas } from '@/components/reservas/calendario';

export const metadata: Metadata = { title: 'Reservas' };

export default function Reservas() {
  return <CalendarioReservas />;
}
