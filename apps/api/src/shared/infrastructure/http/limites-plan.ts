import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UseGuards,
  applyDecorators,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { LIMITE_DEL_PLAN, PLAN_SIN_FUNCION } from '@tallerlab/contracts';
import type { Funcion } from '../../domain/plan.js';
import { PlanDelTaller } from '../taller/plan-del-taller.js';

/** 403 de una función que el plan del taller no incluye. */
export const planSinFuncion = (mensaje: string): ForbiddenException =>
  new ForbiddenException({ statusCode: 403, code: PLAN_SIN_FUNCION, message: mensaje });

/** 403 de un tope del plan: usuarios, bahías o WhatsApp. */
export const limiteDelPlan = (mensaje: string): ForbiddenException =>
  new ForbiddenException({ statusCode: 403, code: LIMITE_DEL_PLAN, message: mensaje });

const FUNCION = 'plan:funcion';

@Injectable()
export class FuncionDelPlanGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly plan: PlanDelTaller,
  ) {}

  async canActivate(contexto: ExecutionContext): Promise<boolean> {
    const funcion = this.reflector.getAllAndOverride<Funcion | undefined>(FUNCION, [
      contexto.getHandler(),
      contexto.getClass(),
    ]);
    if (!funcion || (await this.plan.tiene(funcion))) return true;
    throw planSinFuncion('Tu plan no incluye esta función. Cambia de plan para usarla.');
  }
}

/** Solo los talleres cuyo plan incluye la función entran a la ruta. */
export const RequiereFuncion = (funcion: Funcion) =>
  applyDecorators(SetMetadata(FUNCION, funcion), UseGuards(FuncionDelPlanGuard));
