import { Inject, Injectable } from '@nestjs/common';
import {
  clavePlantillaCorreo,
  type ClavePlantillaCorreo,
  type PlantillaCorreo,
  type TextoPlantillaCorreo,
} from '@tallerlab/contracts';
import { Result } from '../../../shared/domain/index.js';
import { correoConMarca } from '../domain/correo-marca.js';
import type { Mensaje } from '../domain/mensajes.js';
import {
  interpolar,
  PLANTILLAS_CORREO,
  validarVariables,
  variablesDe,
} from '../domain/plantillas-correo.js';
import {
  PLANTILLAS_REPOSITORIO,
  type PlantillasRepositorio,
} from '../domain/plantillas-repositorio.js';
import { CONTACTO_TALLER, type ContactoTaller } from '../domain/puertos.js';

const EJEMPLO = {
  nombreCliente: 'Ana',
  placa: 'ABC12D',
  numeroOrden: '184',
  total: '$ 150.000',
  importe: '$ 30.000',
  repuesto: 'Pastillas de freno',
  fechaReserva: 'martes, 9 de marzo, 10:00 a. m.',
  fechaVencimiento: '31 de marzo',
  kmEstimados: '12.450',
  cambio: 'le toca cambiar el aceite en unos 10 días',
};

@Injectable()
export class PlantillasCorreo {
  constructor(
    @Inject(PLANTILLAS_REPOSITORIO) private readonly repo: PlantillasRepositorio,
    @Inject(CONTACTO_TALLER) private readonly marca: ContactoTaller,
  ) {}

  async listar(): Promise<PlantillaCorreo[]> {
    const guardadas = await this.repo.listar();
    return clavePlantillaCorreo.options.map((clave) => {
      const { nombre, asunto, cuerpo } = PLANTILLAS_CORREO[clave];
      return {
        clave,
        nombre,
        variables: variablesDe(clave),
        predeterminada: { asunto, cuerpo },
        personalizada: guardadas.get(clave) ?? null,
      };
    });
  }

  async guardar(clave: ClavePlantillaCorreo, texto: TextoPlantillaCorreo) {
    if (!validarVariables(clave, texto)) return Result.fail('VARIABLE_INVALIDA' as const);
    await this.repo.guardar(clave, texto);
    return Result.ok(undefined);
  }

  restaurar(clave: ClavePlantillaCorreo) {
    return this.repo.borrar(clave);
  }

  async previsualizar(clave: ClavePlantillaCorreo, texto: TextoPlantillaCorreo, base: string) {
    if (!validarVariables(clave, texto)) return Result.fail('VARIABLE_INVALIDA' as const);
    const taller = await this.marca.contactoTaller();
    const ruta = '/mi-moto';
    const variables = {
      ...EJEMPLO,
      ...(clave === 'tecnomecanica' ? { fechaVencimiento: '4 de marzo' } : {}),
      taller: taller.nombre,
      enlace: `${base}${ruta}`,
    };
    return Result.ok(
      correoConMarca(
        taller,
        base,
        ruta,
        interpolar(texto.asunto, variables),
        interpolar(texto.cuerpo, variables),
      ),
    );
  }

  async paraEnviar(base: string, mensaje: Mensaje) {
    const taller = await this.marca.contactoTaller();
    const aviso = mensaje.correo;
    const plantilla =
      aviso && ((await this.repo.buscar(aviso.clave)) ?? PLANTILLAS_CORREO[aviso.clave]);
    const variables = { ...aviso?.variables, enlace: `${base}${mensaje.ruta}` };
    const asunto = plantilla ? interpolar(plantilla.asunto, variables) : mensaje.titulo;
    const cuerpo =
      aviso && plantilla ? interpolar(plantilla.cuerpo, variables) + aviso.nota : mensaje.cuerpo;
    return {
      ...correoConMarca(taller, base, mensaje.ruta, asunto, cuerpo),
      ...(taller.correo ? { responderA: taller.correo } : {}),
    };
  }
}
