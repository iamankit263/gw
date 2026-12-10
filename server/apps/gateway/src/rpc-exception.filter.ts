import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import type { Response } from 'express';

interface RpcErrorShape {
  status?: number;
  message?: string;
  code?: string;
  details?: { field: string; message: string }[];
}

function isRpcErrorShape(error: unknown): error is RpcErrorShape {
  return typeof error === 'object' && error !== null && ('status' in error || 'message' in error);
}

@Catch()
export class RpcToHttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      response.status(exception.getStatus()).json(exception.getResponse());
      return;
    }

    if (isRpcErrorShape(exception)) {
      const status = typeof exception.status === 'number' ? exception.status : 500;
      response.status(status).json({
        statusCode: status,
        message: exception.message ?? 'Internal server error',
        ...(exception.code ? { code: exception.code } : {}),
        ...(exception.details ? { details: exception.details } : {}),
      });
      return;
    }

    response.status(500).json({ statusCode: 500, message: 'Internal server error' });
  }
}
