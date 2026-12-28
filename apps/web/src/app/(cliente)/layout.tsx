import Link from 'next/link';
import { CampanaPendientes } from '@/components/cliente/campana-pendientes';
import { NombreTaller } from '@/components/nombre-taller';
import { MarcaVisualTaller } from '@/components/marca-visual-taller';

export default function ClienteLayout({ children }: LayoutProps<'/'>) {
  return (
    <MarcaVisualTaller>
      <div className="flex min-h-full flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-3 bg-card px-4 shadow-[0_1px_0_var(--border)]">
          <Link href="/" className="font-heading text-xl font-bold">
            <NombreTaller />
          </Link>
          <CampanaPendientes />
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      </div>
    </MarcaVisualTaller>
  );
}
