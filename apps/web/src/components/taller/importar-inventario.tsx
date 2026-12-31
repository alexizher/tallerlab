'use client';

import {
  type ErrorFila,
  type FilaInventario,
  leerCsvInventario,
  MAX_FILAS_IMPORTACION,
  PLANTILLA_INVENTARIO,
  type ResultadoImportacion,
  resultadoImportacion,
} from '@tallerlab/contracts';
import { Download, Upload } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';

type Estado =
  | { tipo: 'inicio' }
  | { tipo: 'revisado'; archivo: string; filas: FilaInventario[]; resumen: ResultadoImportacion }
  | { tipo: 'errores'; archivo: string; errores: ErrorFila[] }
  | { tipo: 'guardado'; resumen: ResultadoImportacion };

const MAX_ERRORES_VISIBLES = 20;

function descargarPlantilla() {
  // El BOM hace que Excel abra las tildes bien.
  const blob = new Blob(['﻿', PLANTILLA_INVENTARIO], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'plantilla-inventario-tallerlab.csv';
  a.click();
  URL.revokeObjectURL(url);
}

/** Carga el inventario desde un CSV de Excel: primero revisa, luego guarda todo junto. */
export function ImportarInventario({ alGuardar }: { readonly alGuardar: () => void }) {
  const { api } = useSesion();
  const [estado, setEstado] = useState<Estado>({ tipo: 'inicio' });
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const enviar = (filas: FilaInventario[], simular: boolean) =>
    api('/inventario/importar', resultadoImportacion, {
      metodo: 'POST',
      cuerpo: { simular, filas },
    });

  async function revisar(archivo: File) {
    setError(null);
    setOcupado(true);
    try {
      const { filas, errores } = leerCsvInventario(await archivo.text());
      if (errores.length > 0) {
        setEstado({ tipo: 'errores', archivo: archivo.name, errores });
      } else if (filas.length === 0) {
        setError('El archivo no tiene repuestos debajo del encabezado.');
      } else if (filas.length > MAX_FILAS_IMPORTACION) {
        setError(`El archivo tiene más de ${MAX_FILAS_IMPORTACION} filas. Divídelo en partes.`);
      } else {
        const resumen = await enviar(filas, true);
        setEstado(
          resumen.errores.length > 0
            ? { tipo: 'errores', archivo: archivo.name, errores: resumen.errores }
            : { tipo: 'revisado', archivo: archivo.name, filas, resumen },
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo leer el archivo');
    } finally {
      setOcupado(false);
    }
  }

  async function guardar(filas: FilaInventario[]) {
    setOcupado(true);
    try {
      setEstado({ tipo: 'guardado', resumen: await enviar(filas, false) });
      alGuardar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section
      aria-labelledby="titulo-importar"
      className="flex flex-col gap-4 rounded-xl bg-card p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 id="titulo-importar" className="font-heading text-xl font-semibold">
          Cargar inventario desde Excel
        </h2>
        <p className="text-sm text-muted-foreground">
          Descarga la plantilla, llénala en Excel y guárdala como <strong>CSV</strong> (Archivo,
          Guardar como, &quot;CSV UTF-8&quot;). Antes de guardar te mostramos qué va a cambiar.
        </p>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium">Formato del archivo</summary>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong>codigo</strong> (obligatorio): el SKU o el código de barras. Si ya existe, se
            actualiza ese repuesto.
          </li>
          <li>
            <strong>nombre</strong> y <strong>precio_venta</strong> (obligatorios). El precio puede
            ir como 18000, 18.000 o $ 18.000.
          </li>
          <li>
            <strong>marca</strong>, <strong>costo</strong> y <strong>stock_minimo</strong>{' '}
            (opcionales). El stock mínimo dispara el aviso de repuesto por agotarse.
          </li>
          <li>
            <strong>cantidad</strong> (opcional): lo que hay contado hoy. En un repuesto que ya
            existe, el stock queda en esa cantidad y el cambio se anota en el kardex.
          </li>
          <li>Sirve con punto y coma o con coma. Las filas vacías se ignoran.</li>
        </ul>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={descargarPlantilla}>
          <Download aria-hidden className="size-4" />
          Descargar plantilla
        </Button>
        <label className="inline-flex h-11 cursor-pointer md:h-9 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground has-[:focus-visible]:outline-2">
          <Upload aria-hidden className="size-4" />
          {ocupado ? 'Revisando…' : 'Subir archivo'}
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            disabled={ocupado}
            onChange={(e) => {
              const archivo = e.target.files?.[0];
              e.target.value = '';
              if (archivo) void revisar(archivo);
            }}
          />
        </label>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {estado.tipo === 'errores' && (
        <div role="alert" className="flex flex-col gap-2 rounded-md bg-destructive/10 p-3 text-sm">
          <p className="font-medium">
            {estado.archivo}: {estado.errores.length} fila(s) con problemas. No se guardó nada;
            corrígelas y súbelo otra vez.
          </p>
          <ul className="flex flex-col gap-1">
            {estado.errores.slice(0, MAX_ERRORES_VISIBLES).map((e) => (
              <li key={`${e.fila}-${e.mensaje}`}>
                Fila {e.fila}: {e.mensaje}
              </li>
            ))}
          </ul>
          {estado.errores.length > MAX_ERRORES_VISIBLES && (
            <p>Y {estado.errores.length - MAX_ERRORES_VISIBLES} más.</p>
          )}
        </div>
      )}

      {estado.tipo === 'revisado' && (
        <div role="status" className="flex flex-col gap-3 rounded-md bg-muted p-3 text-sm">
          <p>
            <strong>{estado.archivo}</strong> está bien: {estado.resumen.nuevos} repuesto(s)
            nuevo(s) y {estado.resumen.actualizados} que ya existían y se actualizan.
          </p>
          <div className="flex gap-2">
            <Button disabled={ocupado} onClick={() => void guardar(estado.filas)}>
              {ocupado ? 'Guardando…' : 'Guardar en el inventario'}
            </Button>
            <Button variant="ghost" onClick={() => setEstado({ tipo: 'inicio' })}>
              Cancelar
            </Button>
          </div>
        </div>
      )}

      {estado.tipo === 'guardado' && (
        <p role="status" className="text-sm font-medium text-estado-listo">
          Listo: {estado.resumen.nuevos} nuevo(s) y {estado.resumen.actualizados} actualizado(s).
        </p>
      )}
    </section>
  );
}
