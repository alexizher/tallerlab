import type { Metadata } from 'next';
import { BuscarFichas } from '@/components/fichas/buscar-fichas';

export const metadata: Metadata = { title: 'Fichas técnicas' };

export default function FichasPagina() {
  return <BuscarFichas />;
}
