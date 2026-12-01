import { HttpException, HttpStatus } from '@nestjs/common';
import { ERROR_CODES } from '@dcmp/api-contracts';

export type PermissionsGuardErrorCode =
  | 'MISSING_METADATA'
  | 'INVALID_METADATA'
  | 'PERMISSION_DENIED';

/**
 * Controlled authorization failures for PermissionsGuard (C2.2-S2).
 */
export class PermissionsGuardException extends HttpException {
  readonly guardCode: PermissionsGuardErrorCode;

  constructor(
    guardCode: PermissionsGuardErrorCode,
    message: string,
    status: HttpStatus = HttpStatus.FORBIDDEN,
    contractCode: string = ERROR_CODES.FORBIDDEN,
  ) {
    super({ code: contractCode, message, guardCode }, status);
    this.guardCode = guardCode;
  }
}

export const PermissionsGuardErrors = {
  missingMetadata: () =>
    new PermissionsGuardException(
      'MISSING_METADATA',
      'Permission metadata is required on routes protected by PermissionsGuard',
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  invalidMetadata: (message: string) =>
    new PermissionsGuardException(
      'INVALID_METADATA',
      message,
      HttpStatus.FORBIDDEN,
      ERROR_CODES.FORBIDDEN,
    ),
  permissionDenied: () =>
    new PermissionsGuardException(
      'PERMISSION_DENIED',
      'Insufficient permissions',
      HttpStatus.FORBIDDEN,
      ERROR_CODES.PERMISSION_DENIED,
    ),
};
