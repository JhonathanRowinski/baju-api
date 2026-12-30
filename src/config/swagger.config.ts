import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
} from '../infra/auth/auth-cookie.service';
import { CSRF_HEADER } from '../infra/auth/csrf/csrf.service';

/**
 * Publica a documentação da API e prepara o Swagger UI para a autenticação por cookies.
 *
 * O OpenAPI exige o cookie de acesso por padrão. As operações públicas e a renovação
 * declaram seus próprios requisitos no controller.
 *
 * @param app Aplicação Nest que hospeda a interface e o documento OpenAPI.
 */
export function configureSwagger(app: INestApplication): void {
  const options = new DocumentBuilder()
    .setTitle('Baju API')
    .setDescription(
      `Execute GET /api/auth/csrf antes do cadastro ou do login. Nas escritas, a interface copia ${CSRF_TOKEN_COOKIE} para ${CSRF_HEADER}.`,
    )
    .setVersion('1.0')
    .addCookieAuth(
      ACCESS_TOKEN_COOKIE,
      {
        type: 'apiKey',
        description: 'Enviado pelo navegador nas rotas autenticadas.',
      },
      ACCESS_TOKEN_COOKIE,
    )
    .addCookieAuth(
      REFRESH_TOKEN_COOKIE,
      {
        type: 'apiKey',
        description: 'Enviado pelo navegador na renovação da sessão.',
      },
      REFRESH_TOKEN_COOKIE,
    )
    .addSecurityRequirements(ACCESS_TOKEN_COOKIE)
    .build();

  SwaggerModule.setup('swagger', app, () => SwaggerModule.createDocument(app, options), {
    swaggerOptions: {
      /**
       * Copia o CSRF para o cabeçalho das escritas em /api/ na origem do Swagger. A função
       * é serializada para o navegador e não tem acesso aos imports do servidor.
       *
       * @param request Requisição do Swagger UI. Na ausência de método, assume GET.
       * @returns Requisição com o cabeçalho atualizado se houver cookie em uma escrita da
       *   API, ou a requisição original nos demais casos.
       * @throws {Error} A URL aponta para outra origem.
       * @throws {TypeError} A URL não pode ser interpretada.
       * @throws {URIError} O valor do cookie contém uma codificação inválida.
       */
      requestInterceptor: function (request: {
        url: string;
        method?: string;
        headers: Record<string, string>;
      }) {
        const browser = globalThis as unknown as {
          location: { origin: string };
          document: { cookie: string };
        };

        const url = new URL(request.url, browser.location.origin);
        const method = request.method?.toUpperCase() ?? 'GET';

        if (url.origin !== browser.location.origin) {
          throw new Error('Origem não permitida.');
        }

        if (!url.pathname.startsWith('/api/') || ['GET', 'HEAD', 'OPTIONS'].includes(method)) {
          return request;
        }

        const cookiePrefix = 'XSRF-TOKEN=';
        const headerName = 'X-XSRF-TOKEN';
        const cookie = browser.document.cookie.split(/;\s*/).find((entry) => entry.startsWith(cookiePrefix));

        if (cookie) {
          const csrfToken = cookie.slice(cookiePrefix.length);
          request.headers[headerName] = decodeURIComponent(csrfToken);
        }

        return request;
      },
    },
    jsonDocumentUrl: 'swagger/v1/swagger.json',
  });
}
