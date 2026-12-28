import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import {
  clavePlantillaCorreo,
  textoPlantillaCorreo,
  type ClavePlantillaCorreo,
  type TextoPlantillaCorreo,
} from '@tallerlab/contracts';
import { PermitidoEnSoloLectura, Roles } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { UrlAppTaller } from '../../../shared/infrastructure/taller/url-app-taller.js';
import { PlantillasCorreo } from '../application/plantillas-correo.js';

const claveValidada = new ZodValidationPipe(clavePlantillaCorreo);
const textoValidado = new ZodValidationPipe(textoPlantillaCorreo);
const mensajeInvalido =
  'Usa únicamente las variables permitidas y escríbelas entre dos pares de llaves.';

@Controller('configuracion/plantillas-correo')
@Roles('ADMIN')
export class PlantillasCorreoController {
  constructor(
    private readonly plantillas: PlantillasCorreo,
    private readonly url: UrlAppTaller,
  ) {}

  @Get()
  listar() {
    return this.plantillas.listar();
  }

  @Put(':clave')
  @HttpCode(204)
  async guardar(
    @Param('clave', claveValidada) clave: ClavePlantillaCorreo,
    @Body(textoValidado) texto: TextoPlantillaCorreo,
  ): Promise<void> {
    const resultado = await this.plantillas.guardar(clave, texto);
    if (!resultado.ok) throw new BadRequestException(mensajeInvalido);
  }

  @Delete(':clave')
  @HttpCode(204)
  restaurar(@Param('clave', claveValidada) clave: ClavePlantillaCorreo) {
    return this.plantillas.restaurar(clave);
  }

  @Post(':clave/vista-previa')
  @PermitidoEnSoloLectura()
  @HttpCode(200)
  async previsualizar(
    @Param('clave', claveValidada) clave: ClavePlantillaCorreo,
    @Body(textoValidado) texto: TextoPlantillaCorreo,
  ) {
    const resultado = await this.plantillas.previsualizar(clave, texto, await this.url.base());
    if (!resultado.ok) throw new BadRequestException(mensajeInvalido);
    return resultado.value;
  }
}
