# Baju API

Backend do Baju em NestJS e TypeScript, com Express, PostgreSQL 17 e Prisma. A API mantém os fluxos de login, renovação e logout consumidos pelo Baju Web.

## Estrutura

| Diretório | Responsabilidade |
| --- | --- |
| `src/config` | Configuração do ambiente e do Swagger. |
| `src/core` | Exceções da aplicação e filtro HTTP global. |
| `src/infra` | Prisma, hashing de senhas e resolução de informações do cliente, incluindo IP, localização e dispositivo. |
| `src/modules/accounts` | Consulta de contas usadas na autenticação. |
| `src/modules/auth` | Contratos HTTP, credenciais, tokens, cookies, sessões e tarefas em `jobs/`. |
| `prisma` | Schema e migrations do PostgreSQL. |
| `.vscode` | Execução em modo debug. |

Os controllers encaminham as operações aos services. Os services executam as regras de negócio e recebem os repositories concretos por injeção de dependência. Os repositories usam o PrismaService para acessar o PostgreSQL.

## Ambiente local

Use Node.js 24 ou 26 LTS, npm e Docker com Compose v2. Os exemplos de terminal usam PowerShell. A geração do certificado pelo comando abaixo requer o SDK do .NET.

1. Execute `npm ci` e copie `.env.example` para `.env`.
2. Preencha `JWT_SIGNING_KEY` com uma chave própria. Por exemplo, gere um valor executando:
   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```
3. Defina `POSTGRES_PASSWORD` e use as mesmas credenciais e porta em `DATABASE_URL`, com os caracteres especiais codificados na URL. O banco se chama `baju`.
4. Gere o certificado HTTPS de desenvolvimento na raiz do projeto:
   ```powershell
   New-Item -ItemType Directory -Force .certs
   dotnet dev-certs https --export-path .certs/localhost.crt --format Pem --no-password
   ```
   Se for necessário abrir o Swagger diretamente no navegador, confie no certificado local da sua máquina ou forneça um certificado já confiável pelos caminhos `HTTPS_CERT_PATH` e `HTTPS_KEY_PATH`.
5. Inicie o PostgreSQL, gere o cliente e aplique as migrations:
   ```powershell
   docker compose up -d --wait postgres
   npm run db:generate
   npm run db:migrate:dev
   ```
6. Execute `npm run start:dev`. A API local usa `https://localhost:3000` e o Swagger fica em `https://localhost:3000/swagger` quando habilitado. O frontend Angular `baju-web` usa seu proxy local para encaminhar `/api/**` para a API.

Para depurar no VS Code, selecione **Depurar Baju API** com o PostgreSQL em execução. Também é possível executar `npm run start:debug` e conectar o depurador do Node. Execute `npm run format` para formatar o código TypeScript e use `npm run lint` e `npm run build` para verificar a aplicação.

Em ambientes que recebem migrations versionadas, execute `npm run db:migrate`. Execute `npm run start:prod` após compilar a API. Quando a terminação TLS for feita no proxy, deixe os dois caminhos HTTPS vazios na aplicação e mantenha `COOKIE_SECURE=true` para o cliente HTTPS. Habilite o Swagger conforme o ambiente.

## Autenticação e sessões

| Operação | Resposta de sucesso |
| --- | --- |
| `POST /api/auth/login` com `email` e `password` | HTTP 200, cookies e datas de expiração. |
| `POST /api/auth/refresh` com o cookie de renovação | HTTP 200, cookies rotacionados e novas datas de expiração. |
| `POST /api/auth/logout` com o cookie de acesso | HTTP 204, sessão revogada e cookies removidos. |

O login usa o parser nativo do NestJS com Express e a validação global dos dados. O corpo JSON usa o limite padrão do Express de 100 KB. Corpos ausentes ou inválidos podem retornar 400, corpos acima do limite retornam 413 e charsets ou codificações incompatíveis retornam 415.

As respostas de login e renovação contêm `accessTokenExpiresAtUtc` e `refreshTokenExpiresAtUtc` em ISO 8601 UTC. Os tokens são emitidos em cookies HttpOnly, com Secure e SameSite=Lax por padrão. O cookie `access_token` é restrito a `/api` e o `refresh_token` é restrito a `/api/auth/refresh`. O guard global exige o cookie de acesso por padrão. Login e renovação dispensam o access token. A renovação verifica o cookie de refresh token e a vigência da sessão. No Swagger, execute o login na mesma origem da API para que o navegador envie automaticamente os cookies nas chamadas posteriores.

O login consulta contas existentes e verifica hashes Argon2id. A migration cria as tabelas `accounts` e `auth_sessions`. Para autenticar, provisione uma conta com o hash gerado pelo `PasswordHasherService`. Contas com hashes de outro formato precisam ser reprovisionadas com Argon2id. As comparações de e-mail ignoram diferenças de caixa e preservam diferenças de acento pela collation ICU definida na migration.

O valor padrão de `JWT_ISSUER` é `Baju.Api` e o de `JWT_AUDIENCE` é `Baju.Web`. A API usa esses valores na emissão e na validação do access token. Após a troca, um access token com os identificadores anteriores falha na validação. Uma sessão que já esteja ativa pode obter um novo access token pela rota de renovação com um refresh token válido.

As durações são configuradas em minutos no arquivo `.env`.

| Variável | Padrão em minutos |
| --- | ---: |
| `ACCESS_TOKEN_LIFETIME_MINUTES` | 60 |
| `REFRESH_TOKEN_LIFETIME_MINUTES` | 4320 |
| `SESSION_LIFETIME_MINUTES` | 10080 |

Cada variável aceita um inteiro positivo e seguro que produza uma data de expiração representável. Quando a variável está ausente, a API usa o valor padrão. No login e na renovação, os tokens e os cookies expiram no prazo configurado ou no limite absoluto da sessão, o que ocorrer primeiro.

Apenas o hash SHA-256 do refresh token é persistido. A renovação troca o hash de forma condicional e respeita o limite absoluto original da sessão. O logout revoga a sessão no banco. A limpeza de sessões expiradas ou revogadas começa após sete dias de execução e se repete a cada sete dias.

## Rede, geolocalização e dispositivo

Em desenvolvimento, o CORS permite `http://localhost:4200` com credenciais. Defina outras origens em `CORS_ORIGINS` quando necessário. Informe em `TRUSTED_PROXIES` apenas endereços e intervalos CIDR efetivamente autorizados a encaminhar IPs. Por padrão a API usa apenas o endereço da conexão.

Para habilitar a geolocalização, baixe a [DB-IP City Lite no formato MMDB](https://db-ip.com/db/download/ip-to-city-lite), descompacte o arquivo e salve-o como `.data/dbip-city-lite.mmdb`. Configure `GEOIP_DATABASE_PATH` no ambiente que usa a base. No ambiente local, o arquivo `.env` aponta para esse caminho. O `.env.example` deixa a opção vazia porque a base é opcional.

A API carrega a base na inicialização e usa o pacote `maxmind` para consultar país, subdivisão e cidade no arquivo local. IPs privados ou reservados são ignorados. Quando a coleção não fornece o código da subdivisão, `stateCode` fica `null`. A aplicação continua disponível se a base estiver ausente, for inválida ou não puder ser lida.

Atribuição dos dados geográficos. [IP Geolocation by DB-IP](https://db-ip.com), licenciados sob [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).

Durante o login, o `ClientInfoService` resolve o IP, consulta sua localização e identifica navegador, sistema operacional e tipo de dispositivo pelo User-Agent. A sessão guarda os metadados de localização e dispositivo. A identificação é aproximada e depende das regras do pacote instalado. Sessões de bots e de agentes sem identificação podem ter metadados vazios.

## Respostas de erro

As respostas de erro usam `statusCode`, `message` e `detail`. AppExceptions podem fornecer texto público específico. O filtro responde às demais exceções com mensagens genéricas em português. Os logs internos registram o contexto HTTP e os tipos da exceção e da causa. Nas falhas de servidor, podem incluir a mensagem pública de uma `AppException`. Um método HTTP sem rota registrada recebe 404. Esse envelope substitui o Problem Details do ASP.NET Core.
