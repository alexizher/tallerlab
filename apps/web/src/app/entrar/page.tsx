import type { Metadata } from 'next';
import { MarcaVisualTaller } from '@/components/marca-visual-taller';
import { IngresoTaller } from '@/components/taller/ingreso-taller';

export const metadata: Metadata = { title: 'Entrar al taller' };

export default function Entrar() {
  return (
    <MarcaVisualTaller>
      <IngresoTaller />
    </MarcaVisualTaller>
  );
}
