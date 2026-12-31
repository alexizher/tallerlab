import { Injectable } from '@nestjs/common';
import { UrlAppTaller } from '../../../shared/infrastructure/taller/url-app-taller.js';
import type { DireccionesApp } from '../domain/puertos.js';

@Injectable()
export class DireccionesAppEnv implements DireccionesApp {
  constructor(private readonly urlApp: UrlAppTaller) {}

  async acceso(token: string): Promise<string> {
    return `${await this.urlApp.base()}/acceso#${token}`;
  }

  definirClavePanel(token: string): string {
    return `${this.urlApp.raiz()}/plataforma/clave#${token}`;
  }

  /** El token va después de "#": el navegador no lo manda al servidor ni queda en registros. */
  async definirClave(token: string): Promise<string> {
    return `${await this.urlApp.base()}/definir-clave#${token}`;
  }
}
