import { applyDecorators, Get, Body, Controller, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import {
  ApiHeader,
  ApiForbiddenResponse,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiInternalServerErrorResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnsupportedMediaTypeResponse,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';

import { PreCsrf } from '../../../core/decorators/pre-csrf.decorator';
import { Public } from '../../../core/decorators/public.decorator';
import { RefreshCsrf } from '../../../core/decorators/refresh-csrf.decorator';
import { ErrorResponseDto } from '../../../core/exceptions/error-response.dto';
import type { AuthenticatedRequest } from '../../../infra/auth/access-token.guard';
import {
  AuthCookieService,
  PRE_SESSION_COOKIE,
  REFRESH_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
} from '../../../infra/auth/auth-cookie.service';
import type { RefreshRequest } from '../../../infra/auth/csrf/csrf.guard';
import { CsrfService, CSRF_HEADER } from '../../../infra/auth/csrf/csrf.service';
import { LoginRequestDto } from '../dtos/login-request.dto';
import { RegisterRequestDto } from '../dtos/register-request.dto';
import { AuthService } from '../services/auth.service';

/**
 * Documenta no OpenAPI o cabeçalho das escritas e a rejeição por CSRF. O exemplo permite
 * que o Swagger UI valide o campo antes de copiar o cookie.
 *
 * @returns Decorator de documentação compartilhado por cadastro, login, renovação e logout.
 */
function ApiCsrf(): MethodDecorator {
  return applyDecorators(
    ApiHeader({ name: CSRF_HEADER, required: true, example: 'automático', description: 'Preenchido pelo Swagger a partir do cookie ' + CSRF_TOKEN_COOKIE + '.' }),
    ApiForbiddenResponse({ type: ErrorResponseDto, description: 'Origem não permitida ou falha na validação do CSRF.' }),
  );
}

/**
 * Expõe o cadastro e o ciclo de autenticação por cookies. Os guards autorizam a operação e os serviços
 * determinam o estado da sessão.
 *
 * O controller traduz os resultados em respostas sem corpo e coordena a emissão ou remoção
 * de cookies pelo AuthCookieService.
 */
@Controller('api/auth')
@ApiTags('Autenticação')
@ApiInternalServerErrorResponse({ type: ErrorResponseDto, description: 'Falha interna ao processar a solicitação de autenticação.' })
export class AuthController {
  /**
   * Reúne os serviços usados para preparar as respostas de autenticação.
   *
   * @param csrfService Prepara a pré-sessão e gera o CSRF do login autenticado.
   * @param authService Cadastra contas, abre, renova e revoga sessões.
   * @param authCookieService Aplica as políticas de emissão e remoção de cookies.
   */
  constructor(
    private readonly csrfService: CsrfService,
    private readonly authService: AuthService,
    private readonly authCookieService: AuthCookieService,
  ) {}

  /**
   * Prepara o navegador para enviar o cadastro ou o login protegido por CSRF.
   *
   * Responde com HTTP 204. Só emite o identificador temporário e o token correspondente
   * quando o CsrfService indica a necessidade de uma nova pré-sessão.
   *
   * @param request Requisição com os cookies atuais de autenticação e de pré-sessão.
   * @param response Resposta que pode receber os dois cookies com o mesmo vencimento.
   * @throws Propaga falhas que impeçam verificar as sessões existentes.
   */
  @Get('csrf')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Public()
  @ApiOperation({ summary: 'Inicializa o pré-CSRF antes do cadastro ou do login.', security: [] })
  @ApiNoContentResponse({ description: 'Pré-sessão preparada ou sessão válida já disponível.' })
  async createPreSession(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const preSession = await this.csrfService.initializePreSession(request);

    if (!preSession) {
      return;
    }

    this.authCookieService.setPreSession(response, preSession.preSessionId, preSession.expiresAt);
    this.authCookieService.setCsrfToken(response, preSession.csrfToken, preSession.expiresAt);
  }

  /**
   * Permite ao cliente confirmar o acesso sem ler os cookies HttpOnly.
   *
   * O AccessTokenGuard já verificou o JWT e a vigência da sessão. O status HTTP 204
   * confirma o acesso sem expor credenciais nem renovar a sessão.
   */
  @Get('session')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Confirma a sessão atual.' })
  @ApiNoContentResponse({ description: 'Sessão ativa confirmada.' })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto, description: 'Token de acesso inválido ou sessão inativa.' })
  session(): void {}

  /**
   * Cadastra a conta após a validação do CSRF da pré-sessão.
   *
   * A resposta HTTP 201 confirma a criação sem abrir sessão nem alterar os cookies.
   *
   * @param registration Nome, e-mail e senha da nova conta.
   * @throws {AppException} O e-mail já está cadastrado ou a criação da conta falha.
   */
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @Public()
  @PreCsrf()
  @ApiCsrf()
  @ApiOperation({ summary: 'Cadastra uma conta.', security: [] })
  @ApiCreatedResponse({ description: 'Conta criada sem iniciar uma sessão.' })
  @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Corpo da requisição ou dados de cadastro inválidos.' })
  @ApiConflictResponse({ type: ErrorResponseDto, description: 'E-mail já cadastrado.' })
  @ApiPayloadTooLargeResponse({ type: ErrorResponseDto, description: 'Corpo da requisição acima do limite permitido.' })
  @ApiUnsupportedMediaTypeResponse({ type: ErrorResponseDto, description: 'Codificação ou conjunto de caracteres não suportado.' })
  register(@Body() registration: RegisterRequestDto): Promise<void> {
    return this.authService.register(registration);
  }

  /**
   * Abre a sessão após o guard aceitar o CSRF da pré-sessão.
   *
   * Com as credenciais aprovadas, descarta o identificador temporário e substitui o CSRF
   * por um token vinculado à sessão criada. A resposta HTTP 200 entrega as credenciais
   * apenas nos cookies.
   *
   * @param request Requisição usada para identificar a origem e o dispositivo do acesso.
   * @param response Resposta que substitui os cookies temporários pelos da sessão.
   * @param credentials E-mail e senha submetidos à autenticação.
   * @throws {AppException} As credenciais são inválidas ou a abertura da sessão falha.
   */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Public()
  @PreCsrf()
  @ApiCsrf()
  @ApiOperation({ summary: 'Inicia uma sessão e retorna os cookies.', security: [] })
  @ApiOkResponse({ description: 'Login concluído e cookies de sessão emitidos.' })
  @ApiBadRequestResponse({ type: ErrorResponseDto, description: 'Corpo da requisição ou dados de login inválidos.' })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto, description: 'E-mail ou senha incorretos.' })
  @ApiPayloadTooLargeResponse({ type: ErrorResponseDto, description: 'Corpo da requisição acima do limite permitido.' })
  @ApiUnsupportedMediaTypeResponse({ type: ErrorResponseDto, description: 'Codificação ou conjunto de caracteres não suportado.' })
  async login(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body() credentials: LoginRequestDto,
  ): Promise<void> {
    const { session, tokens } = await this.authService.login(credentials, request);

    this.authCookieService.clearCookie(response, PRE_SESSION_COOKIE);

    const csrfToken = this.csrfService.createCsrfToken(session.id);

    this.authCookieService.setCsrfToken(response, csrfToken, session.absoluteExpiresAtUtc);
    this.authCookieService.setAccessRefreshToken(response, tokens);
  }

  /**
   * Renova o acesso mesmo quando o JWT está ausente ou expirado. O CsrfGuard já identificou
   * a sessão pelo refresh token e validou o CSRF correspondente.
   *
   * Após a rotação, responde com HTTP 200 e substitui somente as credenciais de
   * autenticação. O CSRF permanece válido para a mesma sessão.
   *
   * @param request Requisição com a sessão recuperada pelo guard.
   * @param response Resposta que recebe os novos cookies de acesso e renovação.
   * @throws {AppException} A sessão não pode mais ser renovada ou a rotação falha.
   */
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Public()
  @RefreshCsrf()
  @ApiCookieAuth(REFRESH_TOKEN_COOKIE)
  @ApiCsrf()
  @ApiOperation({ summary: 'Renova a sessão e atualiza os cookies.' })
  @ApiOkResponse({ description: 'Sessão renovada e cookies de autenticação atualizados.' })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto, description: 'Token de renovação inválido ou sessão não renovável.' })
  async refresh(
    @Req() request: RefreshRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const tokens = await this.authService.refresh(request.refreshSession);

    this.authCookieService.setAccessRefreshToken(response, tokens);
  }

  /**
   * Encerra a sessão identificada pelo access token após a validação CSRF.
   *
   * Somente após a revogação no banco, a resposta HTTP 204 instrui o navegador a remover os
   * cookies de autenticação, pré-sessão e CSRF.
   *
   * @param request Requisição com o identificador confirmado pelo AccessTokenGuard.
   * @param response Resposta que expira os cookies em seus escopos originais.
   * @throws {AppException} A sessão perdeu a vigência ou a revogação falhou.
   */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCsrf()
  @ApiOperation({ summary: 'Encerra a sessão e remove os cookies.' })
  @ApiNoContentResponse({ description: 'Sessão revogada e cookies expirados.' })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto, description: 'Token de acesso inválido ou sessão já inativa.' })
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.authService.logout(request.authSessionId);

    this.authCookieService.clearCookies(response);
  }
}
