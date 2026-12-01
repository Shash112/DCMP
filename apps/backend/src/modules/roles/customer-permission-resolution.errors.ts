import { HttpException, HttpStatus } from '@nestjs/common';
import { ERROR_CODES } from '@dcmp/api-contracts';

export type CustomerPermissionResolutionErrorCode =
  | 'MISSING_TENANT'
  | 'UNTRUSTED_TENANT'
  | 'INVALID_ORGANIZATION'
  | 'MISSING_USER'
  | 'INVALID_USER'
  | 'USER_MISMATCH'
  | 'USER_NOT_IN_TENANT'
  | 'DATABASE_FAILURE'
  /** C2.2-S4 — Prisma runtime / resolution provider unavailable (D-C22-S4-03). */
  | 'PRISMA_RUNTIME_UNAVAILABLE';

/**
 * Controlled fail-closed errors for customer permission resolution (C2.2-S1).
 * Does not expose SQL/Prisma internals in the HTTP body.
 */
export class CustomerPermissionResolutionException extends HttpException {
  readonly resolutionCode: CustomerPermissionResolutionErrorCode;

  constructor(
    resolutionCode: CustomerPermissionResolutionErrorCode,
    message: string,
    status: HttpStatus,
    contractCode: string = ERROR_CODES.FORBIDDEN,
  ) {
    super({ code: contractCode, message, resolutionCode }, status);
    this.resolutionCode = resolutionCode;
  }
}

export const CustomerPermissionResolutionErrors = {
  missingTenant: () =>
    new CustomerPermissionResolutionException(
      'MISSING_TENANT',
      'Trusted tenant context is required',
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  untrustedTenant: (detail = 'Untrusted tenant context source') =>
    new CustomerPermissionResolutionException(
      'UNTRUSTED_TENANT',
      detail,
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  invalidOrganization: () =>
    new CustomerPermissionResolutionException(
      'INVALID_ORGANIZATION',
      'Organization id must be a UUID',
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  missingUser: () =>
    new CustomerPermissionResolutionException(
      'MISSING_USER',
      'Authenticated user id is required',
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  invalidUser: () =>
    new CustomerPermissionResolutionException(
      'INVALID_USER',
      'User id must be a UUID',
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  userMismatch: () =>
    new CustomerPermissionResolutionException(
      'USER_MISMATCH',
      'User id does not match trusted tenant user id',
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  userNotInTenant: () =>
    new CustomerPermissionResolutionException(
      'USER_NOT_IN_TENANT',
      'User is not an active member of the organization',
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  databaseFailure: (message = 'Permission resolution database failure') =>
    new CustomerPermissionResolutionException(
      'DATABASE_FAILURE',
      message,
      HttpStatus.SERVICE_UNAVAILABLE,
      ERROR_CODES.INTERNAL_SERVER_ERROR,
    ),
  prismaRuntimeUnavailable: (
    message = 'Role and permission resolution is unavailable',
  ) =>
    new CustomerPermissionResolutionException(
      'PRISMA_RUNTIME_UNAVAILABLE',
      message,
      HttpStatus.SERVICE_UNAVAILABLE,
      ERROR_CODES.INTERNAL_SERVER_ERROR,
    ),
};
