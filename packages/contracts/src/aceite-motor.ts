/** Aceites y piezas que se nombran con "aceite" y no son el del motor. */
const OTRO_USO =
  /transmisi|caja|horquilla|suspensi|amortiguador|barra|hidr[aá]ulic|direcci[oó]n|diferencial|cadena|freno|filtro|tamiz|colador|cedazo|bomba|ret[eé]n|empaque|tap[oó]n|radiador|sensor|\b2 ?t\b|dos tiempos/i;
/** 20W50, 10W-40, 0W20... Los de caja empiezan en 75W. */
const VISCOSIDAD_DE_MOTOR = /\b(?:0|5|10|15|20|25)w[- ]?\d{2}\b/i;

/** Un vehículo lleva un solo aceite de motor: el nuevo reemplaza al anterior, sea la marca que sea. */
export function esAceiteDeMotor(nombre: string): boolean {
  if (OTRO_USO.test(nombre)) return false;
  if (/\b(?:75|80|85|90)w/i.test(nombre)) return false;
  return /^\s*aceite\b/i.test(nombre) || VISCOSIDAD_DE_MOTOR.test(nombre);
}
