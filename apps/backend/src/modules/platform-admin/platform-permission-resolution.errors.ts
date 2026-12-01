import { HttpException, HttpStatus } from '@nestjs/common';
import { ERROR_CODES } from '@dcmp/api-contracts';

export type PlatformPermissionResolutionErrorCode =
  | 'MISSING_ADMIN'
  | 'INVALID_ADMIN'
  | 'ADMIN_NOT_FOUND'
  | 'ADMIN_INACTIVE'
  | 'DATABASE_FAILURE'
  /** C2.2-S5-C — Prisma runtime / resolution provider unavailable. */
  | 'PRISMA_RUNTIME_UNAVAILABLE';

/**
 * Controlled fail-closed errors for platform permission resolution (C2.2-S5-A).
 * Does not expose SQL/Prisma internals in the HTTP body.
 */
export class PlatformPermissionResolutionException extends HttpException {
  readonly resolutionCode: PlatformPermissionResolutionErrorCode;

  constructor(
    resolutionCode: PlatformPermissionResolutionErrorCode,
    message: string,
    status: HttpStatus,
    contractCode: string = ERROR_CODES.FORBIDDEN,
  ) {
    super({ code: contractCode, message, resolutionCode }, status);
    this.resolutionCode = resolutionCode;
  }
}

export const PlatformPermissionResolutionErrors = {
  missingAdmin: () =>
    new PlatformPermissionResolutionException(
      'MISSING_ADMIN',
      'Platform admin id is required',
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  invalidAdmin: () =>
    new PlatformPermissionResolutionException(
      'INVALID_ADMIN',
      'Platform admin id must be a UUID',
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  adminNotFound: () =>
    new PlatformPermissionResolutionException(
      'ADMIN_NOT_FOUND',
      'Platform admin was not found',
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  adminInactive: () =>
    new PlatformPermissionResolutionException(
      'ADMIN_INACTIVE',
      'Platform admin is inactive',
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  databaseFailure: (message = 'Platform permission resolution database failure') =>
    new PlatformPermissionResolutionException(
      'DATABASE_FAILURE',
      message,
      HttpStatus.SERVICE_UNAVAILABLE,
      ERROR_CODES.INTERNAL_SERVER_ERROR,
    ),
  prismaRuntimeUnavailable: (
    message = 'Platform role and permission resolution is unavailable',
  ) =>
    new PlatformPermissionResolutionException(
      'PRISMA_RUNTIME_UNAVAILABLE',
      message,
      HttpStatus.SERVICE_UNAVAILABLE,
      ERROR_CODES.INTERNAL_SERVER_ERROR,
    ),
};
