/** El proveedor pidió esperar antes de volver a intentar el evento del outbox. */
export class ReintentarEvento extends Error {
  constructor(
    message: string,
    readonly esperaMs: number,
  ) {
    super(message);
    this.name = 'ReintentarEvento';
  }
}
