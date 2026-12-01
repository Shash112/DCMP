import { HttpException, HttpStatus } from '@nestjs/common';
import { ERROR_CODES } from '@dcmp/api-contracts';

export type PlatformPermissionsGuardErrorCode =
  | 'INVALID_PRINCIPAL'
  | 'MISSING_METADATA'
  | 'INVALID_METADATA'
  | 'PERMISSION_DENIED';

/**
 * Controlled authorization failures for PlatformPermissionsGuard (C2.2-S5-B).
 */
export class PlatformPermissionsGuardException extends HttpException {
  readonly guardCode: PlatformPermissionsGuardErrorCode;

  constructor(
    guardCode: PlatformPermissionsGuardErrorCode,
    message: string,
    status: HttpStatus = HttpStatus.FORBIDDEN,
    contractCode: string = ERROR_CODES.FORBIDDEN,
  ) {
    super({ code: contractCode, message, guardCode }, status);
    this.guardCode = guardCode;
  }
}

export const PlatformPermissionsGuardErrors = {
  invalidPrincipal: (message = 'Invalid platform authentication context') =>
    new PlatformPermissionsGuardException(
      'INVALID_PRINCIPAL',
      message,
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  missingMetadata: () =>
    new PlatformPermissionsGuardException(
      'MISSING_METADATA',
      'Permission metadata is required on routes protected by PlatformPermissionsGuard',
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  invalidMetadata: (message: string) =>
    new PlatformPermissionsGuardException(
      'INVALID_METADATA',
      message,
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  permissionDenied: () =>
    new PlatformPermissionsGuardException(
      'PERMISSION_DENIED',
      'Insufficient platform permissions',
      HttpStatus.FORBIDDEN,
      ERROR_CODES.PERMISSION_DENIED,
    ),
};
