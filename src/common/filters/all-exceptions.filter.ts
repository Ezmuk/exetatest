import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : null;

    const responseObject =
      exceptionResponse && typeof exceptionResponse === 'object'
        ? (exceptionResponse as {
            code?: unknown;
            message?: unknown;
          })
        : null;
    const code =
      typeof responseObject?.code === 'string'
        ? responseObject.code
        : this.getErrorCode(status);
    const message = this.getErrorMessage(status);

    const stack =
      exception instanceof Error ? exception.stack : JSON.stringify(exception);

    let dbErrorMessage: string | null = null;
    if (exception && typeof exception === 'object') {
      const errObj = exception as Record<string, unknown>;
      const originalError = errObj.original ?? errObj.parent;
      if (originalError) {
        if (originalError instanceof Error) {
          dbErrorMessage = originalError.message;
        } else if (typeof originalError === 'object') {
          const dbErrObj = originalError as Record<string, unknown>;
          dbErrorMessage =
            typeof dbErrObj.message === 'string'
              ? dbErrObj.message
              : JSON.stringify(originalError);
        } else {
          dbErrorMessage =
            typeof originalError === 'string' ||
            typeof originalError === 'number' ||
            typeof originalError === 'boolean'
              ? String(originalError)
              : JSON.stringify(originalError);
        }
      }
    }

    const logMessage = dbErrorMessage
      ? `${stack}\nOriginal/Parent Database Error: ${dbErrorMessage}`
      : stack;

    this.logger.error(
      `${request.method} ${request.url} -> ${status}`,
      logMessage,
    );

    response.status(status).json({ error: { code, message } });
  }

  private getErrorCode(status: number): string {
    const errorCodes: Record<number, string> = {
      [HttpStatus.BAD_REQUEST]: 'BAD_REQUEST',
      [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
      [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
      [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
      [HttpStatus.CONFLICT]: 'CONFLICT',
      [HttpStatus.TOO_MANY_REQUESTS]: 'TOO_MANY_REQUESTS',
    };
    return errorCodes[status] ?? 'INTERNAL_SERVER_ERROR';
  }

  private getErrorMessage(status: number): string {
    const errorMessages: Record<number, string> = {
      [HttpStatus.BAD_REQUEST]: 'Les données envoyées sont invalides.',
      [HttpStatus.UNAUTHORIZED]: 'Authentification requise ou invalide.',
      [HttpStatus.FORBIDDEN]:
        'Vous n’êtes pas autorisé à effectuer cette action.',
      [HttpStatus.NOT_FOUND]: 'La ressource demandée est introuvable.',
      [HttpStatus.CONFLICT]:
        'Cette action est en conflit avec l’état actuel de la ressource.',
      [HttpStatus.TOO_MANY_REQUESTS]:
        'Trop de requêtes. Veuillez réessayer plus tard.',
    };

    if (status >= 500) {
      return 'Une erreur interne est survenue.';
    }

    return errorMessages[status] ?? 'La requête n’a pas pu être traitée.';
  }
}
