
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import type { ErrorResponseDto } from '../dtos/error-response.dto';
import { AppException } from '../exceptions/app.exception';

const DEFAULT_MESSAGES: Partial<Record<number, string>> = {
  400: 'Não foi possível processar a solicitação.',
  401: 'É necessário autenticar-se para continuar.',
  403: 'Você não possui permissão para realizar esta operação.',
  404: 'O recurso solicitado não foi encontrado.',
  405: 'Esta operação não é permitida.',
  408: 'O tempo limite da requisição foi excedido.',
  409: 'A operação gerou um conflito com os dados existentes.',
  413: 'O conteúdo enviado excede o tamanho permitido.',
  415: 'O formato do conteúdo enviado não é suportado.',
  422: 'Não foi possível processar os dados informados.',
  429: 'Muitas solicitações. Tente novamente mais tarde.',
  500: 'Ocorreu um erro interno ao executar a operação.',
  501: 'Esta operação ainda não está disponível.',
  502: 'Não foi possível concluir a comunicação com o serviço.',
  503: 'O serviço está temporariamente indisponível.',
  504: 'O tempo limite da operação foi excedido.',
};

const PARSER_STATUSES: Partial<Record<string, number>> = {
  'entity.parse.failed': 400,
  'request.aborted': 400,
  'request.size.invalid': 400,
  'entity.too.large': 413,
  'parameters.too.many': 413,
  'charset.unsupported': 415,
  'encoding.unsupported': 415,
};

/**
 * Centraliza o tratamento das exceções HTTP, padronizando as respostas
 * públicas e registrando as falhas para diagnóstico interno.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  /**
   * Intercepta e registra a exceção antes de compor a resposta HTTP.
   *
   * Preserva as mensagens das AppExceptions e utiliza mensagens genéricas
   * para as demais falhas, evitando expor detalhes internos ao cliente.
   *
   * @param exception Exceção interceptada durante a requisição.
   * @param host Contexto HTTP associado à exceção.
   */
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const knownStatus = this.getStatus(exception);
    const statusCode = knownStatus ?? HttpStatus.INTERNAL_SERVER_ERROR;

    this.log(statusCode, exception, request);

    if (response.headersSent) {
      if (!response.writableEnded) {
        response.end();
      }

      return;
    }

    const body: ErrorResponseDto = {
      statusCode,
      message: DEFAULT_MESSAGES[statusCode] ?? 'Não foi possível concluir a operação.',
      detail: null,
    };

    if (knownStatus !== undefined && exception instanceof AppException) {
      const publicBody = exception.getResponse() as ErrorResponseDto;

      body.message = publicBody.message;
      body.detail = publicBody.detail;
    }

    response.status(statusCode).json(body);
  }

  /**
   * Identifica o status HTTP associado à exceção.
   *
   * Reconhece exceções HTTP do NestJS e erros de parsing do Express,
   * considerando somente códigos de erro entre 400 e 599.
   *
   * @param exception Exceção interceptada pelo filtro.
   * @returns Status HTTP válido ou undefined caso não seja identificado.
   */
  private getStatus(exception: unknown): number | undefined {
    let status: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
    } else if (
      exception instanceof Error &&
      'type' in exception &&
      typeof exception.type === 'string' &&
      'status' in exception &&
      PARSER_STATUSES[exception.type] === exception.status
    ) {
      status = exception.status;
    }

    if (
      typeof status === 'number' &&
      Number.isInteger(status) &&
      status >= 400 &&
      status <= 599
    ) {
      return status;
    }

    return undefined;
  }

  /**
   * Registra o contexto HTTP e as informações da exceção para diagnóstico.
   *
   * Falhas do cliente são registradas em nível de debug. Falhas internas
   * incluem a mensagem e o stack trace da exceção e de sua causa original,
   * quando disponível.
   *
   * @param statusCode Código HTTP associado à falha.
   * @param exception Exceção original interceptada pelo filtro.
   * @param request Requisição associada à falha.
   */
  private log(
    statusCode: number,
    exception: unknown,
    request: Request,
  ): void {
    const route: unknown = request.route?.path;
    const path = typeof route === 'string' ? route : 'Rota não identificada';
    const context = `${request.method} ${path} - HTTP ${statusCode}`;

    if (statusCode < 500) {
      this.logger.debug(context);
      return;
    }

    if (!(exception instanceof Error)) {
      this.logger.error(`${context}: Erro interno não identificado.`);
      return;
    }

    this.logger.error(
      `${context}: ${exception.message}`,
      exception.stack,
    );

    if (exception.cause instanceof Error) {
      this.logger.error(
        `Erro inicial: ${exception.cause.message}`,
        exception.cause.stack,
      );
    }
  }
}
