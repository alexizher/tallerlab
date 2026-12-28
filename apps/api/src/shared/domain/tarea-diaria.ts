/** Repositorio de exclusión distribuida para trabajos de plataforma que corren una vez al día. */
export interface TareaDiariaRepositorio {
  /** true si esta llamada reclamó la tarea del día (nadie la había corrido). */
  reclamar(nombre: string, dia: string): Promise<boolean>;
}

export const TAREA_DIARIA_REPOSITORIO = Symbol('TareaDiariaRepositorio');
