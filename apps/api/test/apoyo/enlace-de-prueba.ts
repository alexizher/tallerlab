import { hashDeTokenEnlace, vencimientoEnlace } from '../../src/shared/domain/index.js';

/**
 * Columnas de `moto` para dejarle un enlace conocido: el hash del token y, por defecto,
 * 90 días de vigencia desde ahora. `venceEn` fija otro vencimiento (por ejemplo uno pasado).
 */
export const enlaceDePrueba = (token: string, venceEn: Date = vencimientoEnlace(new Date())) => ({
  enlaceHash: hashDeTokenEnlace(token),
  enlaceVenceEn: venceEn,
});
