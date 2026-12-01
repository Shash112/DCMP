import { HttpException, HttpStatus } from '@nestjs/common';
import { ERROR_CODES } from '@dcmp/api-contracts';

export class OrganizationsHttpException extends HttpException {
  constructor(
    code: string,
    message: string,
    status: HttpStatus,
    extras?: Record<string, unknown>,
  ) {
    super({ code, message, ...extras }, status);
  }
}

export const OrganizationsErrors = {
  notFound: (message = 'Organization not found for the authenticated tenant') =>
    new OrganizationsHttpException(
      ERROR_CODES.RESOURCE_NOT_FOUND,
      message,
      HttpStatus.NOT_FOUND,
    ),
  validation: (message: string, details?: Array<{ field?: string; issue: string }>) =>
    new OrganizationsHttpException(
      ERROR_CODES.VALIDATION_ERROR,
      message,
      HttpStatus.BAD_REQUEST,
      details ? { errors: details } : undefined,
    ),
  databaseFailure: (message = 'Organization service database failure') =>
    new OrganizationsHttpException(
      ERROR_CODES.INTERNAL_SERVER_ERROR,
      message,
      HttpStatus.SERVICE_UNAVAILABLE,
    ),
};
