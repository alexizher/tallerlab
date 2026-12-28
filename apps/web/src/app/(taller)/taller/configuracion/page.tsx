import type { Metadata } from 'next';
import { InicioConfiguracion } from '@/components/configuracion/panel';

export const metadata: Metadata = { title: 'Configuración' };

export default function Configuracion() {
  return <InicioConfiguracion />;
}
