import type { Metadata } from 'next';
import { PrimerosPasos } from '@/components/taller/primeros-pasos/inicio';

export const metadata: Metadata = { title: 'Empezar' };

export default function Empezar() {
  return <PrimerosPasos />;
}
