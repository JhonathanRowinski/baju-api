import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

import { ACCESS_TOKEN_COOKIE } from '../modules/auth/services/auth-cookie.service';

/**
 * Publica a documentação OpenAPI com autenticação pelos cookies do navegador.
 *
 * @param app Instância HTTP que hospedará a interface do Swagger.
 */
export function configureSwagger(app: INestApplication): void {
  const options = new DocumentBuilder()
    .setTitle('Baju API')
    .setDescription(
      'Operações de login, renovação e encerramento da sessão. Execute o login para que o navegador armazene os cookies e os envie nas operações seguintes.',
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
      'refresh_token',
      {
        type: 'apiKey',
        description: 'Enviado pelo navegador na renovação da sessão.',
      },
      'refresh_token',
    )
    .addSecurityRequirements(ACCESS_TOKEN_COOKIE)
    .build();

  SwaggerModule.setup(
    'swagger',
    app,
    () => SwaggerModule.createDocument(app, options),
    {
      swaggerOptions: { withCredentials: true },
      jsonDocumentUrl: 'swagger/v1/swagger.json',
    },
  );
}
