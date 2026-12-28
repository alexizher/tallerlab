import { Global, Injectable, Module } from '@nestjs/common';
import { RELOJ, type Reloj } from '../domain/index.js';

@Injectable()
export class RelojSistema implements Reloj {
  ahora(): Date {
    return new Date();
  }
}

@Global()
@Module({
  providers: [{ provide: RELOJ, useClass: RelojSistema }],
  exports: [RELOJ],
})
export class RelojModule {}
