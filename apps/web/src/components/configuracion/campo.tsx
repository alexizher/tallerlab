import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface CampoProps extends React.ComponentProps<typeof Input> {
  readonly etiqueta: string;
  readonly ayuda?: string | undefined;
  readonly name: string;
}

export function Campo({ etiqueta, ayuda, name, ...props }: CampoProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={name}>{etiqueta}</Label>
      <Input id={name} name={name} {...props} />
      {ayuda && <p className="text-sm text-muted-foreground">{ayuda}</p>}
    </div>
  );
}

export function Aviso({ mensaje }: { mensaje: { tipo: 'ok' | 'error'; texto: string } | null }) {
  if (!mensaje) return null;
  return (
    <p
      role={mensaje.tipo === 'error' ? 'alert' : 'status'}
      className={
        mensaje.tipo === 'error' ? 'text-sm text-destructive' : 'text-sm text-estado-listo'
      }
    >
      {mensaje.texto}
    </p>
  );
}

export type Mensaje = { tipo: 'ok' | 'error'; texto: string } | null;

export function textoError(error: unknown): string {
  return error instanceof Error ? error.message : 'No se pudo guardar';
}
