import type { Metadata } from 'next';
import { DiasCerrados } from '@/components/taller/dias-cerrados';

export const metadata: Metadata = { title: 'Días cerrados' };

export default function DiasCerradosPagina() {
  return <DiasCerrados />;
}
