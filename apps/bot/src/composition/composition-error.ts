import { HttpException } from '@nestjs/common';

const statuses = {
  INVALID_COMPOSITION: 400,
  INVALID_COMPOSITION_ID: 400,
  COMPOSITION_NOT_FOUND: 404,
  COMPOSITION_IN_USE: 409,
  COMPOSITION_UNAVAILABLE: 503,
} as const;

export type CompositionErrorCode = keyof typeof statuses;

export class CompositionError extends HttpException {
  constructor(readonly code: CompositionErrorCode) {
    super({ statusCode: statuses[code], code }, statuses[code]);
  }
}
