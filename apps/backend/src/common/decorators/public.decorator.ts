import { SetMetadata } from '@nestjs/common';
import { IS_PUBLIC_KEY } from '../authorization/permission-metadata.types';

/**
 * Marks a route as public for a *future* global authorization enablement.
 * Unused by live controllers in C2.2-S2 (no APP_GUARD; no live route classification).
 */
export const Public = (): MethodDecorator & ClassDecorator =>
  SetMetadata(IS_PUBLIC_KEY, true);
