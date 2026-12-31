import { Suspense } from 'react';
import { BandaSoloLectura } from '@/components/taller/banda-solo-lectura';
import { NavegacionTaller } from '@/components/taller/navegacion';
import { PendientesSinConexion } from '@/components/taller/pendientes-sin-conexion';
import { RequierePersonal } from '@/components/taller/requiere-personal';
import { ProveedorCola } from '@/lib/cola';
import { ProveedorPrimerosPasos } from '@/lib/use-primeros-pasos';
import { MarcaVisualTaller } from '@/components/marca-visual-taller';

export default function TallerLayout({ children }: LayoutProps<'/'>) {
  return (
    <MarcaVisualTaller>
      <ProveedorCola>
        <ProveedorPrimerosPasos>
          <div className="flex min-h-full flex-1 flex-col md:flex-row">
            <Suspense>
              <NavegacionTaller />
            </Suspense>
            <main className="min-w-0 flex-1 p-4 md:p-6">
              <RequierePersonal>
                <BandaSoloLectura />
                <PendientesSinConexion />
                <Suspense>{children}</Suspense>
              </RequierePersonal>
            </main>
          </div>
        </ProveedorPrimerosPasos>
      </ProveedorCola>
    </MarcaVisualTaller>
  );
}
