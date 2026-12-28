import { leerConfiguracion } from './configuracion.ts';
import { Emuladores } from './servidor.ts';

const config = leerConfiguracion(process.env);
new Emuladores(config).crearServidor().listen(config.puerto, config.host, () => {
  process.stdout.write(`Servicios emulados en http://${config.host}:${config.puerto}\n`);
});
