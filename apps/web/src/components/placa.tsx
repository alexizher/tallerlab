import { cn } from '@/lib/utils';

interface PlacaProps {
  placa: string;
  ciudad?: string;
  size?: 'sm' | 'lg';
  className?: string;
}

/**
 * Placa colombiana de moto o carro particular: fondo amarillo, letras negras, ciudad abajo.
 * Es la identidad visual de cada vehículo en la app; el amarillo no se usa en
 * ningún otro lugar.
 */
export function Placa({ placa, ciudad, size = 'sm', className }: PlacaProps) {
  const letras = placa.slice(0, 3);
  const resto = placa.slice(3);
  return (
    <span
      role="img"
      aria-label={`Placa ${letras} ${resto}`}
      className={cn(
        'inline-flex flex-col items-center rounded-[0.35em] border-[0.12em] border-grafito bg-placa font-heading leading-none text-grafito',
        size === 'lg'
          ? 'px-[0.45em] pt-[0.18em] pb-[0.12em] text-6xl md:text-8xl'
          : 'px-2 pt-0.5 pb-0.5 text-lg',
        className,
      )}
    >
      <span className="font-bold tracking-wide">
        {letras}
        <span className="ml-[0.18em]">{resto}</span>
      </span>
      {ciudad && (
        <span className="mt-[0.1em] text-[0.22em] font-semibold tracking-normal">{ciudad}</span>
      )}
    </span>
  );
}
