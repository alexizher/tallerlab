import type { Metadata } from 'next';
import { AvisosTelegram } from '@/components/avisos-telegram';

export const metadata: Metadata = { title: 'Avisos' };

export default function PerfilAvisos() {
  return (
    <section className="flex max-w-xl flex-col gap-4">
      <h1 className="font-heading text-3xl font-semibold">Avisos</h1>
      <AvisosTelegram explicar />
    </section>
  );
}
