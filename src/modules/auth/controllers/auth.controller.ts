import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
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

import { Public } from '../../../core/decorators/public.decorator';
import { ErrorResponseDto } from '../../../core/dtos/error-response.dto';
import { AuthSessionResponseDto } from '../dtos/auth-session-response.dto';
import { LoginRequestDto } from '../dtos/login-request.dto';
import type { AuthenticatedRequest } from '../guards/access-token.guard';
import { AuthCookieService } from '../services/auth-cookie.service';
import { AuthService } from '../services/auth.service';

/** Expõe as rotas de autenticação por cookies. */
@Controller('api/auth')
@ApiTags('Autenticação')
@ApiInternalServerErrorResponse({ type: ErrorResponseDto })
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly authCookieService: AuthCookieService,
  ) {}

  /**
   * Autentica as credenciais e inicia uma sessão com cookies HttpOnly.
   * A resposta informa as datas de expiração dos tokens.
   */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Public()
  @ApiOperation({
    summary: 'Inicia uma sessão e retorna os cookies.',
    security: [],
  })
  @ApiOkResponse({ type: AuthSessionResponseDto })
  @ApiBadRequestResponse({ type: ErrorResponseDto })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  @ApiPayloadTooLargeResponse({ type: ErrorResponseDto })
  @ApiUnsupportedMediaTypeResponse({
    type: ErrorResponseDto,
    description: 'Charset ou codificação incompatível com o parser.',
  })
  async login(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Body() credentials: LoginRequestDto,
  ): Promise<AuthSessionResponseDto> {
    const tokens = await this.authService.login(credentials, request);

    return this.authCookieService.setCookies(response, tokens);
  }

  /** Renova a sessão a partir do cookie e substitui ambos os cookies. */
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Public()
  @ApiCookieAuth('refresh_token')
  @ApiOperation({ summary: 'Renova a sessão e atualiza os cookies.' })
  @ApiOkResponse({ type: AuthSessionResponseDto })
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSessionResponseDto> {
    const tokens = await this.authService.refresh(
      this.authCookieService.getRefreshToken(request),
    );

    return this.authCookieService.setCookies(response, tokens);
  }

  /** Revoga a sessão autenticada e limpa os cookies da resposta. */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Encerra a sessão e remove os cookies.' })
  @ApiNoContentResponse()
  @ApiUnauthorizedResponse({ type: ErrorResponseDto })
  async logout(
    @Req() request: AuthenticatedRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.authService.logout(request.authSessionId);
    this.authCookieService.clearCookies(response);
  }
}
