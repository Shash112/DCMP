import { HttpException, HttpStatus } from '@nestjs/common';
import { ERROR_CODES } from '@dcmp/api-contracts';

export class DepartmentsHttpException extends HttpException {
  constructor(
    code: string,
    message: string,
    status: HttpStatus,
    extras?: Record<string, unknown>,
  ) {
    super({ code, message, ...extras }, status);
  }
}

export const DepartmentsErrors = {
  notFound: (message = 'Department not found for the authenticated tenant') =>
    new DepartmentsHttpException(
      ERROR_CODES.RESOURCE_NOT_FOUND,
      message,
      HttpStatus.NOT_FOUND,
    ),
  validation: (message: string, details?: Array<{ field?: string; issue: string }>) =>
    new DepartmentsHttpException(
      ERROR_CODES.VALIDATION_ERROR,
      message,
      HttpStatus.BAD_REQUEST,
      details ? { errors: details } : undefined,
    ),
  conflict: (message = 'Department code already exists in this organization') =>
    new DepartmentsHttpException(
      ERROR_CODES.STATE_CONFLICT,
      message,
      HttpStatus.CONFLICT,
    ),
  hasDependencies: (message: string) =>
    new DepartmentsHttpException(
      ERROR_CODES.RESOURCE_HAS_DEPENDENCIES,
      message,
      HttpStatus.BAD_REQUEST,
    ),
  databaseFailure: (message = 'Department service database failure') =>
    new DepartmentsHttpException(
      ERROR_CODES.INTERNAL_SERVER_ERROR,
      message,
      HttpStatus.SERVICE_UNAVAILABLE,
    ),
};
