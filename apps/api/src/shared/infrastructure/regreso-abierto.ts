/** Mano de obra que dejó dicho cuándo volver y todavía no se ha cumplido. */
export const REGRESO_ABIERTO = {
  tipo: 'MANO_OBRA' as const,
  regresoCerradoEn: null,
  OR: [{ vidaKm: { not: null } }, { vidaTiempo: { not: null } }],
};
