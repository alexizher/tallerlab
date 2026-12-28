/// <reference lib="dom" />
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CDPSession, Locator, Page } from '@playwright/test';

/** Pantalla de celular más la franja del subtítulo: 390 x 844 puntos en total. */
export const PANTALLA = { width: 390, height: 760 };
const FRANJA = 84;
const ESCALA = 2;
const SALIDA = new URL('../../web/public/demos/', import.meta.url).pathname;

interface Cuadro {
  readonly archivo: string;
  readonly en: number;
}
interface Subtitulo {
  readonly texto: string;
  readonly en: number;
}

/** Círculo que marca cada toque: sin él no se entiende qué botón se oprimió. */
export function marcarToques(): void {
  addEventListener(
    'pointerdown',
    (e) => {
      const punto = document.createElement('div');
      punto.style.cssText = `position:fixed;z-index:99999;pointer-events:none;width:44px;height:44px;border-radius:50%;left:${e.clientX - 22}px;top:${e.clientY - 22}px;background:rgb(30 79 143/.35);border:2px solid rgb(30 79 143/.8)`;
      document.documentElement.append(punto);
      punto.animate([{ transform: 'scale(.5)' }, { transform: 'scale(1.2)', opacity: 0 }], 700);
      setTimeout(() => punto.remove(), 680);
    },
    true,
  );
}

/** Graba la página por CDP: el video de Playwright sale con muy poca calidad para texto. */
export class Grabadora {
  private readonly cuadros: Cuadro[] = [];
  private readonly subtitulos: Subtitulo[] = [];
  private cdp!: CDPSession;
  private enPortada = 0;

  constructor(
    private readonly page: Page,
    private readonly nombre: string,
    private readonly temporal: string,
  ) {}

  async empezar(texto: string): Promise<void> {
    rmSync(this.temporal, { recursive: true, force: true });
    mkdirSync(this.temporal, { recursive: true });
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      const archivo = join(this.temporal, `${String(this.cuadros.length).padStart(5, '0')}.jpg`);
      writeFileSync(archivo, Buffer.from(data, 'base64'));
      this.cuadros.push({ archivo, en: metadata.timestamp ?? Date.now() / 1000 });
      void this.cdp.send('Page.screencastFrameAck', { sessionId });
    });
    this.explicar(texto);
    await this.cdp.send('Page.startScreencast', {
      format: 'jpeg',
      quality: 95,
      maxWidth: PANTALLA.width * ESCALA,
      maxHeight: PANTALLA.height * ESCALA,
    });
    await this.pausa(1400);
  }

  explicar(texto: string): void {
    this.subtitulos.push({ texto, en: Date.now() / 1000 });
  }

  /** Marca el momento que se usa como imagen fija antes de reproducir. */
  portada(): void {
    this.enPortada = Date.now() / 1000;
  }

  pausa(ms = 700): Promise<void> {
    return this.page.waitForTimeout(ms);
  }

  /** Baja o sube despacio hasta dejar el elemento a la vista. */
  async mostrar(elemento: Locator, bloque: 'center' | 'start' = 'center'): Promise<void> {
    await elemento.evaluate(
      (nodo, block) => nodo.scrollIntoView({ behavior: 'smooth', block }),
      bloque,
    );
    await this.pausa(850);
  }

  async tocar(elemento: Locator): Promise<void> {
    await this.mostrar(elemento);
    await elemento.click();
    await this.pausa();
  }

  async escribir(elemento: Locator, texto: string): Promise<void> {
    await this.mostrar(elemento);
    await elemento.click();
    await elemento.fill('');
    await elemento.pressSequentially(texto, { delay: 35 });
    await this.pausa(350);
  }

  async firmar(lienzo: Locator): Promise<void> {
    await this.mostrar(lienzo);
    const caja = await lienzo.boundingBox();
    if (!caja) throw new Error('No se ve el espacio de la firma.');
    const y = caja.y + caja.height / 2;
    await this.page.mouse.move(caja.x + 60, y);
    await this.page.mouse.down();
    for (let i = 1; i <= 44; i++) {
      await this.page.mouse.move(
        caja.x + 60 + i * 4.5,
        y + Math.sin(i / 2.2) * (30 - i / 2) + Math.cos(i / 5) * 8,
      );
      await this.page.waitForTimeout(14);
    }
    await this.page.mouse.up();
    await this.pausa(500);
  }

  async terminar(): Promise<void> {
    await this.pausa(2200);
    const fin = Date.now() / 1000;
    await this.cdp.send('Page.stopScreencast');
    const inicio = this.cuadros[0]?.en;
    if (inicio === undefined) throw new Error('No se grabó ningún cuadro.');
    const lista = this.cuadros.map(({ archivo, en }, i) => {
      const hasta = this.cuadros[i + 1]?.en ?? fin;
      return `file '${archivo}'\nduration ${Math.max(hasta - en, 0.001).toFixed(4)}`;
    });
    const guion = join(this.temporal, 'cuadros.txt');
    writeFileSync(guion, `${lista.join('\n')}\nfile '${this.cuadros.at(-1)!.archivo}'\n`);
    const franjas = await this.dibujarFranjas();
    this.codificar(guion, franjas, inicio, fin);
  }

  private async dibujarFranjas(): Promise<string[]> {
    await this.page.goto('/privacidad');
    await this.page.setViewportSize({ width: PANTALLA.width, height: FRANJA });
    const archivos: string[] = [];
    for (const [i, { texto }] of this.subtitulos.entries()) {
      await this.page.evaluate((t) => {
        const franja = document.createElement('p');
        franja.textContent = t;
        franja.style.cssText =
          'position:fixed;inset:0;z-index:99999;margin:0;display:flex;align-items:center;justify-content:center;padding:0 22px;text-align:center;text-wrap:balance;background:#1b2228;color:#fff;font-size:19px;line-height:1.3;font-weight:500';
        document.body.append(franja);
      }, texto);
      const archivo = join(this.temporal, `franja-${i}.png`);
      await this.page.screenshot({ path: archivo });
      archivos.push(archivo);
    }
    return archivos;
  }

  private codificar(guion: string, franjas: string[], inicio: number, fin: number): void {
    const ancho = PANTALLA.width * ESCALA;
    const alto = PANTALLA.height * ESCALA;
    const filtros = [
      `[0:v]fps=30,scale=${ancho}:${alto},pad=${ancho}:${alto + FRANJA * ESCALA}:0:0:color=0x1b2228[v0]`,
      ...franjas.map((_, i) => {
        const desde = i === 0 ? 0 : this.subtitulos[i]!.en - inicio;
        const hasta = (this.subtitulos[i + 1]?.en ?? fin + 1) - inicio;
        return `[v${i}][${i + 1}:v]overlay=0:${alto}:enable='gte(t,${desde.toFixed(3)})*lt(t,${hasta.toFixed(3)})'[v${i + 1}]`;
      }),
    ];
    mkdirSync(SALIDA, { recursive: true });
    const video = join(SALIDA, `${this.nombre}.mp4`);
    const comun = ['-hide_banner', '-loglevel', 'error', '-y'];
    execFileSync('ffmpeg', [
      ...comun,
      ...['-f', 'concat', '-safe', '0', '-i', guion],
      ...franjas.flatMap((f) => ['-i', f]),
      ...['-filter_complex', filtros.join(';'), '-map', `[v${franjas.length}]`],
      ...['-t', (fin - inicio).toFixed(2), '-c:v', 'libx264', '-preset', 'slow', '-crf', '27'],
      ...['-pix_fmt', 'yuv420p', '-movflags', '+faststart', video],
    ]);
    execFileSync('ffmpeg', [
      ...comun,
      ...['-ss', Math.max(this.enPortada - inicio, 0).toFixed(2), '-i', video, '-frames:v', '1'],
      ...['-c:v', 'libwebp', '-quality', '78', join(SALIDA, `${this.nombre}.webp`)],
    ]);
  }
}
