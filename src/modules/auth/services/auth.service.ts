import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JsonWebTokenError } from '@nestjs/jwt';
import type { AuthSession } from '@prisma/client';
import type { Request } from 'express';
import { randomUUID } from 'node:crypto';

import { MAX_EXPIRATION_MS, MINUTE_MS } from '../../../config/auth-lifetime.config';
import { ErrorCode } from '../../../core/exceptions/error-code';
import { AppException } from '../../../core/exceptions/app.exception';
import { AuthCookieService } from '../../../infra/auth/auth-cookie.service';
import { AuthTokenService, type AuthTokens } from '../../../infra/auth/auth-token.service';
import { ClientInfoService } from '../../../infra/client-info/client-info.service';
import { PasswordHasherService } from '../../../infra/password-hasher/password-hasher.service';
import { AccountsRepository } from '../../accounts/repositories/accounts.repository';
import type { LoginRequestDto } from '../dtos/login-request.dto';
import type { RegisterRequestDto } from '../dtos/register-request.dto';
import { AuthSessionRepository } from '../repositories/auth-session.repository';

/** Formato de UUID exigido para consultar a sessão indicada pelo campo sid do JWT. */
const SESSION_ID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/**
 * Resultado interno do login que permite emitir os cookies sem consultar novamente a sessão
 * criada.
 */
interface LoginResult {
  /** ID que vincula o novo CSRF à sessão e limite absoluto de validade do cookie. */
  session: Pick<AuthSession, 'id' | 'absoluteExpiresAtUtc'>;

  /** Credenciais destinadas exclusivamente aos cookies HttpOnly. */
  tokens: AuthTokens;
}

/**
 * Coordena o cadastro, a autenticação da conta e a abertura, consulta, renovação e revogação das
 * sessões.
 *
 * Os guards e o CsrfService consultam a vigência sem alterar as credenciais. As operações
 * de login e renovação só entregam os tokens ao controller após a persistência.
 */
@Injectable()
export class AuthService {
  /**
   * Reúne as dependências que verificam as credenciais e mantêm as sessões.
   *
   * @param jwtService Verifica os JWTs conforme a configuração do AuthModule.
   * @param accountsRepository Cria contas e as localiza no login e na renovação.
   * @param authSessionRepository Consulta e persiste o estado e o hash de cada sessão.
   * @param passwordHasherService Gera e verifica o hash da senha.
   * @param authCookieService Lê o access token da requisição.
   * @param authTokenService Emite as credenciais e deriva o hash de renovação.
   * @param clientInfoService Identifica a origem e o dispositivo no login.
   * @param configService Fornece os prazos de renovação e de duração absoluta.
   */
  constructor(
    private readonly jwtService: JwtService,
    private readonly accountsRepository: AccountsRepository,
    private readonly authSessionRepository: AuthSessionRepository,
    private readonly passwordHasherService: PasswordHasherService,
    private readonly authCookieService: AuthCookieService,
    private readonly authTokenService: AuthTokenService,
    private readonly clientInfoService: ClientInfoService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Verifica a disponibilidade do e-mail antes de gerar o hash da senha e criar a conta
   * sem iniciar uma sessão.
   *
   * @param registration Dados validados para o cadastro público.
   * @throws {AppException} O e-mail já está em uso ou a criação da conta falha.
   */
  async register(registration: RegisterRequestDto): Promise<void> {
    try {
      const email = this.normalizeEmail(registration.email);
      const account = await this.accountsRepository.findByEmail(email);

      if (account) {
        throw new AppException(HttpStatus.CONFLICT, null, 'Usuário já cadastrado.');
      }

      const passwordHash = await this.passwordHasherService.hash(registration.password);

      await this.accountsRepository.create({
        id: randomUUID(),
        name: registration.name,
        email,
        passwordHash,
      });
    } catch (error) {
      if (error instanceof AppException) {
        throw error;
      }

      throw this.operationFailed('Não foi possível criar a conta.', error);
    }
  }

  /**
   * Verifica a senha da conta localizada pelo e-mail normalizado e registra uma sessão com
   * os dados disponíveis do cliente.
   *
   * O limite absoluto é definido na abertura. O banco recebe o hash do refresh token e o
   * controller recebe a credencial para emissão em cookie.
   *
   * @param credentials E-mail e senha apresentados no login.
   * @param request Requisição usada para obter informações de localização e dispositivo.
   * @returns Identidade e expiração absoluta da sessão criada, acompanhadas das credenciais
   *   iniciais.
   * @throws {AppException} A conta não existe, a senha não confere ou a abertura da sessão
   *   falha.
   */
  async login(credentials: LoginRequestDto, request: Request): Promise<LoginResult> {
    try {
      const email = this.normalizeEmail(credentials.email);
      const account = await this.accountsRepository.findByEmail(email);

      const passwordIsValid =
        account && (await this.passwordHasherService.verify(credentials.password, account.passwordHash));

      if (!account || !passwordIsValid) {
        throw new AppException(
          HttpStatus.UNAUTHORIZED,
          ErrorCode.INVALID_CREDENTIALS,
          'Credenciais inválidas.',
          'Verifique seus dados e tente novamente.',
        );
      }

      const sessionId = randomUUID();
      const now = new Date();
      const sessionLifetimeMinutes = this.configService.getOrThrow<number>('SESSION_LIFETIME_MINUTES');
      const sessionExpiresAt = now.getTime() + sessionLifetimeMinutes * MINUTE_MS;
      const absoluteExpiresAtUtc = new Date(Math.min(sessionExpiresAt, MAX_EXPIRATION_MS));
      const refreshExpiresAt = this.getRefreshExpiration(now, absoluteExpiresAtUtc);

      const accessToken = this.authTokenService.createAccessToken(account, sessionId, absoluteExpiresAtUtc);
      const refreshToken = this.authTokenService.createRefreshToken(refreshExpiresAt);
      const refreshTokenHash = this.authTokenService.hashRefreshToken(refreshToken.value);

      const clientInfo = this.clientInfoService.getClientInfo(request);

      await this.authSessionRepository.create({
        id: sessionId,
        accountId: account.id,
        refreshTokenHash,
        createdAtUtc: now,
        refreshTokenExpiresAtUtc: refreshToken.expiresAt,
        absoluteExpiresAtUtc,
        ...clientInfo.location,
        ...clientInfo.device,
      });

      return {
        session: { id: sessionId, absoluteExpiresAtUtc },
        tokens: { accessToken, refreshToken },
      };
    } catch (error) {
      if (error instanceof AppException) {
        throw error;
      }

      throw this.operationFailed('Não foi possível concluir o login.', error);
    }
  }

  /**
   * Identifica a sessão autenticada pelo JWT do cookie de acesso. O AccessTokenGuard usa o
   * resultado para autorizar a rota e o CsrfService para preservar uma sessão ativa ao
   * preparar o login.
   *
   * Verifica a assinatura e a vigência do JWT, o emissor, o público e o formato do ID antes
   * de consultar a situação da sessão no banco.
   *
   * @param request Requisição que pode conter o cookie de acesso.
   * @returns ID da sessão vigente ou null se o token estiver ausente, inválido ou associado
   *   a uma sessão inexistente ou inativa.
   * @throws Propaga falhas de processamento ou de banco que impeçam a verificação.
   */
  async getSessionIdByAccessToken(request: Request): Promise<string | null> {
    const accessToken = this.authCookieService.getAccessToken(request);

    if (!accessToken) {
      return null;
    }

    let claims: { sid?: unknown; exp?: unknown };

    try {
      claims = await this.jwtService.verifyAsync<typeof claims>(accessToken);
    } catch (error) {
      if (error instanceof JsonWebTokenError) {
        return null;
      }

      throw error;
    }

    const sessionId = claims.sid;

    if (
      typeof claims.exp !== 'number' ||
      typeof sessionId !== 'string' ||
      !SESSION_ID_PATTERN.test(sessionId)
    ) {
      return null;
    }

    const isActive = await this.authSessionRepository.isActive(sessionId, new Date());

    return isActive ? sessionId : null;
  }

  /**
   * Localiza pelo hash do refresh token uma sessão que ainda admite renovação.
   *
   * A inicialização do pré-CSRF e o guard de renovação consultam a mesma regra de vigência.
   * A consulta preserva o hash e os prazos existentes.
   *
   * @param refreshToken Credencial opaca obtida do cookie de renovação.
   * @returns Sessão recuperável ou null se faltar a credencial, o hash não corresponder ou
   *   a sessão estiver revogada ou com algum dos dois prazos vencido.
   * @throws Propaga falhas de infraestrutura ao consultar o registro.
   */
  async getSessionByRefreshToken(refreshToken: string | undefined): Promise<AuthSession | null> {
    if (!refreshToken?.trim()) {
      return null;
    }

    const refreshTokenHash = this.authTokenService.hashRefreshToken(refreshToken);

    const session = await this.authSessionRepository.findByRefreshTokenHash(refreshTokenHash);
    const now = new Date();

    if (
      !session ||
      session.revokedAtUtc !== null ||
      session.refreshTokenExpiresAtUtc <= now ||
      session.absoluteExpiresAtUtc <= now
    ) {
      return null;
    }

    return session;
  }

  /**
   * Renova as credenciais da sessão já verificada pelo CsrfGuard, preservando o
   * identificador e o limite absoluto do login.
   *
   * A atualização exige uma sessão vigente e o mesmo hash lido pelo guard. Se outra
   * requisição já usou a credencial, a rotação não se confirma.
   *
   * @param session Registro recuperado pelo refresh token antes da validação CSRF.
   * @returns Novos tokens de acesso e renovação após a troca condicional do hash.
   * @throws {AppException} A conta está ausente, a sessão não admite mais a rotação ou a
   *   operação falha.
   */
  async refresh(session: AuthSession): Promise<AuthTokens> {
    try {
      const account = await this.accountsRepository.findById(session.accountId);

      if (!account) {
        throw this.invalidSession(ErrorCode.REFRESH_TOKEN_INVALID);
      }

      const now = new Date();
      const refreshExpiresAt = this.getRefreshExpiration(now, session.absoluteExpiresAtUtc);

      const accessToken = this.authTokenService.createAccessToken(
        account,
        session.id,
        session.absoluteExpiresAtUtc,
      );

      const refreshToken = this.authTokenService.createRefreshToken(refreshExpiresAt);
      const nextHash = this.authTokenService.hashRefreshToken(refreshToken.value);

      const rotated = await this.authSessionRepository.rotateRefreshTokenHash(
        session.refreshTokenHash,
        nextHash,
        now,
        refreshToken.expiresAt,
      );

      if (!rotated) {
        throw this.invalidSession(ErrorCode.REFRESH_TOKEN_INVALID);
      }

      return { accessToken, refreshToken };
    } catch (error) {
      if (error instanceof AppException) {
        throw error;
      }

      throw this.operationFailed('Não foi possível atualizar a sessão.', error);
    }
  }

  /**
   * Revoga a sessão vigente antes que o controller remova os cookies.
   * Se a sessão perder a vigência após a validação de acesso, retorna um 401 com código nulo
   * para que o cliente encerre o acesso local sem iniciar outra renovação.
   *
   * @param sessionId ID confirmado pelo AccessTokenGuard para o logout.
   * @throws {AppException} A sessão já está inativa, não existe ou não pôde ser revogada.
   */
  async logout(sessionId: string): Promise<void> {
    try {
      const revoked = await this.authSessionRepository.revoke(sessionId, new Date());

      if (!revoked) {
        throw this.invalidSession(null);
      }
    } catch (error) {
      if (error instanceof AppException) {
        throw error;
      }

      throw this.operationFailed('Não foi possível encerrar a sessão.', error);
    }
  }

  /**
   * Uniformiza a identificação da conta no cadastro e no login.
   *
   * @param email Endereço informado pelo usuário.
   * @returns E-mail em minúsculas sem espaços externos.
   */
  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  /**
   * Limita a validade deslizante do refresh token tanto no login quanto na renovação.
   *
   * @param now Instante UTC da emissão.
   * @param absoluteExpiresAt Limite definido ao abrir a sessão.
   * @returns Menor prazo entre a janela de renovação e a duração máxima da sessão.
   */
  private getRefreshExpiration(now: Date, absoluteExpiresAt: Date): Date {
    const lifetimeMinutes = this.configService.getOrThrow<number>('REFRESH_TOKEN_LIFETIME_MINUTES');
    const slidingExpiresAt = now.getTime() + lifetimeMinutes * MINUTE_MS;

    return new Date(Math.min(slidingExpiresAt, absoluteExpiresAt.getTime()));
  }

  /**
   * Prepara a resposta de sessão inválida durante a renovação ou a revogação.
   *
   * @param code REFRESH_TOKEN_INVALID na renovação ou null na revogação.
   * @returns Exceção HTTP 401 com orientação para um novo login.
   */
  private invalidSession(code: ErrorCode | null): AppException {
    return new AppException(
      HttpStatus.UNAUTHORIZED,
      code,
      'Sessão inválida ou expirada.',
      'Faça login novamente para continuar.',
    );
  }

  /**
   * Separa a mensagem pública de uma falha interna da causa que interrompeu a operação.
   *
   * @param message Texto destinado ao cliente para o fluxo afetado.
   * @param cause Erro original mantido fora do corpo da resposta.
   * @returns Exceção HTTP 500 com orientação para tentar novamente.
   */
  private operationFailed(message: string, cause: unknown): AppException {
    return new AppException(
      HttpStatus.INTERNAL_SERVER_ERROR,
      null,
      message,
      'Tente novamente mais tarde.',
      cause,
    );
  }
}
