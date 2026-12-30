# Baju API

Backend do Baju em NestJS e TypeScript, com Express, PostgreSQL 17 e Prisma. A API mantém os fluxos de cadastro, login, renovação e logout consumidos pelo Baju Web.

## Estrutura

| Diretório | Responsabilidade |
| --- | --- |
| `src/config` | Configuração do ambiente e do Swagger. |
| `src/core` | Decorators de acesso e seleção de contexto CSRF, exceções, contrato de erro e filtro HTTP global. |
| `src/infra/auth` | AccessTokenGuard exige uma sessão vigente nas rotas protegidas. AuthCookieService centraliza os quatro cookies. AuthTokenService gera o JWT, o refresh token e seu hash. |
| `src/infra/auth/csrf` | CsrfGuard verifica a origem e seleciona o contexto. CsrfService assina e valida o identificador temporário e os tokens CSRF. |
| `src/infra` | Prisma, hashing de senhas e resolução de informações do cliente, incluindo IP, localização e dispositivo. |
| `src/modules/accounts` | Criação e consulta de contas usadas na autenticação. |
| `src/modules/auth` | AuthController, AuthService, AuthSessionRepository e limpeza em `tasks/`. |
| `prisma` | Schema e migrations do PostgreSQL. |
| `.vscode` | Execução em modo debug. |

Os controllers encaminham as operações aos services. Os services executam as regras de negócio e recebem os repositories concretos por injeção de dependência. Os repositories usam o PrismaService para acessar o PostgreSQL.

## Ambiente local

Use Node.js 24 ou 26 LTS, npm e Docker com Compose v2. Os exemplos de terminal usam PowerShell. A geração do certificado pelo comando abaixo requer o SDK do .NET.

1. Execute `npm ci` e copie `.env.example` para `.env`.
2. Preencha `JWT_SIGNING_KEY` e `CSRF_SIGNING_KEY` com chaves independentes de pelo menos 32 bytes. Execute uma vez por chave.
   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```
3. Defina `POSTGRES_PASSWORD` e use as mesmas credenciais e porta em `DATABASE_URL`, com os caracteres especiais codificados na URL. O banco se chama `baju`.
4. Gere o certificado HTTPS de desenvolvimento na raiz do projeto:
   ```powershell
   New-Item -ItemType Directory -Force .certs
   dotnet dev-certs https --export-path .certs/localhost.crt --format Pem --no-password
   ```
   Para acessar a API pelo navegador, confie no certificado de desenvolvimento da sua máquina ou forneça um certificado já confiável pelos caminhos `HTTPS_CERT_PATH` e `HTTPS_KEY_PATH`.
5. Inicie o PostgreSQL, gere o cliente e aplique as migrations:
   ```powershell
   docker compose up -d --wait postgres
   npm run db:generate
   npm run db:migrate:dev
   ```
6. Execute `npm run start:dev`. A API local usa `https://localhost:3000` e o Swagger fica em `https://localhost:3000/swagger` quando habilitado. O frontend em `https://localhost:4200` acessa a API diretamente. Em instalações existentes, ajuste `CORS_ORIGINS=https://localhost:4200` no `.env` e reinicie a API.

Para depurar no VS Code, selecione **Depurar Baju API** com o PostgreSQL em execução. Também é possível executar `npm run start:debug` e conectar o depurador do Node. Execute `npm run format` para formatar o código TypeScript e use `npm run lint` e `npm run build` para verificar a aplicação.

Em ambientes que recebem migrations versionadas, execute `npm run db:migrate`. Execute `npm run start:prod` após compilar a API. Quando a terminação TLS for feita no proxy, deixe os dois caminhos HTTPS vazios na aplicação e mantenha `COOKIE_SECURE=true` para o cliente HTTPS. Habilite o Swagger conforme o ambiente.

## Autenticação e sessões

Todas as respostas de autenticação usam `Cache-Control: no-store`. O prefixo das rotas é `/api/auth`. As respostas de sucesso não têm corpo. Os prazos são internos e os tokens são transportados em cookies.

| Operação | Sucesso | Rejeição de autenticação |
| --- | --- | --- |
| `GET /csrf` | 204, prepara a pré-sessão quando necessário | Pública |
| `POST /register` com `name`, `email` e `password` | 201, cria a conta sem emitir cookies | 409 se o e-mail já estiver cadastrado |
| `POST /login` com `email` e `password` | 200, emite os cookies de autenticação e CSRF | 401 `INVALID_CREDENTIALS` |
| `GET /session` | 204, sessão confirmada pelo guard de acesso | 401 `ACCESS_TOKEN_INVALID` |
| `POST /refresh` | 200, atualiza as credenciais sem trocar o CSRF | 401 `REFRESH_TOKEN_INVALID` |
| `POST /logout` | 204, revoga a sessão e expira os cookies | 401 `ACCESS_TOKEN_INVALID` se o guard negar acesso ou `code: null` se a sessão já estiver inativa na revogação |

### Proteção CSRF

O primeiro `APP_GUARD` confere o JWT e a sessão ativa. Apenas `@Public()` dispensa essa etapa. O segundo, `CsrfGuard`, verifica a origem e exige o cabeçalho `X-XSRF-TOKEN` igual ao cookie legível `XSRF-TOKEN` nas escritas, inclusive públicas. Em GET, HEAD e OPTIONS, o `CsrfGuard` dispensa tanto a verificação de origem quanto a do token. A consulta `GET /api/auth/session` continua exigindo um access token válido. Uma origem rejeitada ou token incorreto resulta em 403 `CSRF_TOKEN_INVALID` sem renovar, rotacionar ou revogar a sessão.

O [Signed Double Submit Cookie](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html) usa HMAC-SHA256 com um valor aleatório e o contexto resolvido pelo servidor. A chave `CSRF_SIGNING_KEY` é obrigatória, independente do JWT e compartilhada pelas instâncias da mesma implantação.

1. Em `GET /api/auth/csrf`, o CsrfService consulta o AuthService primeiro pelo access token e só depois pelo refresh token, se necessário. Quando encontra uma sessão ativa ou recuperável, preserva os cookies. Também reutiliza a pré-sessão vigente com CSRF correspondente, sem estender seu prazo. Caso contrário, o AuthController usa o AuthCookieService para emitir `pre_session` HttpOnly com expiração assinada e `XSRF-TOKEN` com o mesmo prazo.
2. `@PreCsrf()` seleciona a pré-sessão no cadastro e no login. O cadastro preserva os cookies. Antes do login, o cliente consulta novamente `GET /api/auth/csrf` para reutilizar ou substituir a pré-sessão. Ao autenticar, a API descarta o contexto temporário e substitui o CSRF por um token vinculado ao ID da sessão até o limite absoluto.
3. `@RefreshCsrf()` indica ao guard que ele deve localizar a sessão pelo hash do refresh token, mesmo sem JWT. O guard entrega a sessão consultada ao controller. O AuthService só rotaciona o hash depois da verificação CSRF, sem repetir a busca. O identificador e o CSRF permanecem estáveis.
4. O logout exige acesso e CSRF da mesma sessão. O servidor revoga a sessão e expira os quatro cookies.

### Uso pelo Swagger

Abra `/swagger` na origem da API. Use **Try it out** e **Execute** na seguinte ordem.

1. Execute `GET /api/auth/csrf` antes de `POST /api/auth/register` para criar uma conta. Para entrar, execute `GET /api/auth/csrf` e depois `POST /api/auth/login` com e-mail e senha. Essas operações dispensam o JWT. O navegador conserva os cookies e o interceptor substitui o exemplo do cabeçalho CSRF pelo valor atual.
2. Confirme o acesso com `GET /api/auth/session`. O sucesso é indicado pelo status 204.
3. Execute `POST /api/auth/refresh` com o cookie de renovação e o CSRF da sessão. A operação dispensa o JWT, inclusive quando o acesso expirou.
4. Use `POST /api/auth/logout` para revogar a sessão. A consulta seguinte deve retornar 401.

Consumidores do contrato anterior devem reconhecer o 204 sem ler JSON e tratar login e renovação como operações sem corpo.

### Cookies e implantação

Use HTTPS e mantenha `COOKIE_DOMAIN` vazio para restringir os cookies ao host. `COOKIE_SECURE=true` é obrigatório em produção e com `COOKIE_SAME_SITE=none`. O padrão é `lax`. No desenvolvimento local, use HTTPS e o mesmo host `localhost` nas duas portas para que o Angular possa ler o cookie CSRF. Inclua em `CORS_ORIGINS` as origens públicas HTTPS do frontend e da API usada pelo Swagger, inclusive atrás de proxy reverso. A lista é explícita e inclui a porta quando não for a padrão. O guard não deriva confiança de Host, protocolo ou cabeçalhos encaminhados. Em desenvolvimento, a origem localhost da API é calculada a partir da porta e do certificado configurados. Nas escritas sem `Origin`, o guard rejeita requisições com `Sec-Fetch-Site: cross-site`. As demais ainda precisam apresentar o CSRF válido.

O cookie `access_token` usa `/api`. Os cookies `refresh_token` e `pre_session` usam `/api/auth` para permitir a consulta de contexto. Esses três cookies são HttpOnly. Somente `XSRF-TOKEN` é legível no caminho `/`. A assinatura da pré-sessão e seu prazo são conferidos no servidor. Falhas de CSRF não disparam recuperação automática.

O cadastro e o login usam o parser nativo do NestJS com Express e a validação global dos dados. O corpo JSON usa o limite padrão do Express de 100 KB. Corpos ausentes ou inválidos podem retornar 400, corpos acima do limite retornam 413 e charsets ou codificações incompatíveis retornam 415.

Login e cadastro validam o e-mail com o mesmo padrão ASCII de até 254 caracteres após remover espaços externos. O login aceita qualquer senha não vazia, inclusive espaços, e verifica a credencial sem remover espaços externos. O cadastro exige nome de até 100 caracteres formado por letras e números, com espaços simples entre palavras, e-mail válido de até 254 caracteres ASCII e senha com pelo menos 8 caracteres, uma letra maiúscula, uma minúscula, um número e um caractere especial (pontuação ou símbolo). A API remove espaços externos do nome e do e-mail, converte o e-mail para minúsculas e preserva a senha para gerar o hash Argon2id. O índice único de e-mail também protege cadastros simultâneos.

Em bases já populadas, antes de aplicar `20261227081626_add_account_name`, crie a coluna `accounts.name` como `VARCHAR(100)` anulável e preencha cada nome com dados autorizados. A migration exige `NOT NULL` sem atribuir nomes padrão. Em bases vazias, basta aplicar as migrations.

O login consulta contas existentes e verifica hashes Argon2id. Contas com hashes de outro formato precisam ser reprovisionadas com Argon2id. As comparações de e-mail ignoram diferenças de caixa e preservam diferenças de acento pela collation ICU definida na migration.

O valor padrão de `JWT_ISSUER` é `Baju.Api` e o de `JWT_AUDIENCE` é `Baju.Web`. A API usa esses valores na emissão e na validação do access token. Após a troca, um access token com os identificadores anteriores falha na validação. Uma sessão que já esteja ativa pode obter um novo access token pela rota de renovação com um refresh token válido e o CSRF correspondente.

As durações são configuradas em minutos no arquivo `.env`.

| Variável | Padrão em minutos |
| --- | ---: |
| `CSRF_PRE_SESSION_LIFETIME_MINUTES` | 10 |
| `ACCESS_TOKEN_LIFETIME_MINUTES` | 60 |
| `REFRESH_TOKEN_LIFETIME_MINUTES` | 4320 |
| `SESSION_LIFETIME_MINUTES` | 10080 |

`CSRF_PRE_SESSION_LIFETIME_MINUTES` controla a duração da pré-sessão e do CSRF temporário. Cada variável aceita um inteiro positivo e seguro que produza uma data de expiração representável. Quando a variável está ausente, a API usa o valor padrão. No login e na renovação, os tokens e os cookies expiram no prazo configurado ou no limite absoluto da sessão, o que ocorrer primeiro.

Apenas o hash SHA-256 do refresh token é persistido. A renovação troca o hash de forma condicional e respeita o limite absoluto original da sessão. O logout revoga a sessão no banco. Uma sessão deixa de ser aceita quando é revogada ou quando vence a expiração absoluta ou a do refresh token. A limpeza remove essas sessões após os primeiros sete dias de execução e se repete a cada sete dias.

## Rede, geolocalização e dispositivo

Em desenvolvimento, o CORS permite `https://localhost:4200` com credenciais. Defina outras origens em `CORS_ORIGINS` quando necessário. Informe em `TRUSTED_PROXIES` apenas endereços e intervalos CIDR efetivamente autorizados a encaminhar IPs. Por padrão a API usa apenas o endereço da conexão.

Para habilitar a geolocalização, baixe a [DB-IP City Lite no formato MMDB](https://db-ip.com/db/download/ip-to-city-lite), descompacte o arquivo e salve-o como `.data/dbip-city-lite.mmdb`. Configure `GEOIP_DATABASE_PATH` no ambiente que usa a base. No ambiente local, o arquivo `.env` aponta para esse caminho. O `.env.example` deixa a opção vazia porque a base é opcional.

A API carrega a base na inicialização e usa o pacote `maxmind` para consultar país, subdivisão e cidade no arquivo local. IPs privados ou reservados são ignorados. Campos ausentes na base, como o código da subdivisão, ficam `null`. Sem base disponível ou sem resultado para o IP, a localização fica `null` e o login continua com a identificação de IP e dispositivo. A API registra um aviso quando o caminho da base não está configurado, quando o carregamento falha ou quando ocorre um erro de consulta.

Atribuição dos dados geográficos. [IP Geolocation by DB-IP](https://db-ip.com), licenciados sob [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).

Durante o login, o `ClientInfoService` resolve o IP, consulta sua localização e identifica navegador, sistema operacional e tipo de dispositivo pelo User-Agent. A sessão guarda os metadados de localização e dispositivo. A identificação é aproximada e depende das regras do pacote instalado. Sessões de bots e de agentes sem identificação podem ter metadados vazios.

## Respostas de erro

Quando um DTO rejeita os dados, a API retorna HTTP 400 com a primeira mensagem definida para o primeiro campo inválido, como `Informe um e-mail válido.`. Se o campo não tiver mensagem pública, o filtro usa a mensagem genérica de HTTP 400. Ao definir mensagens nos decorators, use texto fixo e preserve a privacidade dos dados recebidos.

As respostas de erro usam `statusCode`, `code`, `message` e `detail`. AppExceptions podem fornecer texto público específico. O filtro responde às demais exceções com mensagens genéricas em português. Para erros 4xx, o filtro registra método, padrão da rota quando disponível e status HTTP em nível de debug. Em falhas 5xx, registra o contexto e o tipo do erro sem mensagens internas nem dados da requisição. O campo `code` está sempre presente e contém um valor de `ErrorCode` ou `null` quando não há identificação específica. O status HTTP permanece em `statusCode`. O cliente só inicia renovação por `ACCESS_TOKEN_INVALID` com status 401. Um método HTTP sem rota registrada recebe 404. Esse envelope substitui o Problem Details do ASP.NET Core.
