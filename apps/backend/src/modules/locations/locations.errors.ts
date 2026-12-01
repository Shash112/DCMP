import { HttpException, HttpStatus } from '@nestjs/common';
import { ERROR_CODES } from '@dcmp/api-contracts';

export class LocationsHttpException extends HttpException {
  constructor(
    code: string,
    message: string,
    status: HttpStatus,
    extras?: Record<string, unknown>,
  ) {
    super({ code, message, ...extras }, status);
  }
}

export const LocationsErrors = {
  notFound: (message = 'Location not found for the authenticated tenant') =>
    new LocationsHttpException(
      ERROR_CODES.RESOURCE_NOT_FOUND,
      message,
      HttpStatus.NOT_FOUND,
    ),
  validation: (message: string, details?: Array<{ field?: string; issue: string }>) =>
    new LocationsHttpException(
      ERROR_CODES.VALIDATION_ERROR,
      message,
      HttpStatus.BAD_REQUEST,
      details ? { errors: details } : undefined,
    ),
  conflict: (message = 'Location code already exists in this organization') =>
    new LocationsHttpException(
      ERROR_CODES.STATE_CONFLICT,
      message,
      HttpStatus.CONFLICT,
    ),
  databaseFailure: (message = 'Location service database failure') =>
    new LocationsHttpException(
      ERROR_CODES.INTERNAL_SERVER_ERROR,
      message,
      HttpStatus.SERVICE_UNAVAILABLE,
    ),
};
