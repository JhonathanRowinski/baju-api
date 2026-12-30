# Convenções da Baju API

Antes de escrever ou modificar código, consulte este arquivo e o README, confira as implementações atuais e preserve alterações locais. Aplique as diretrizes abaixo em todas as tarefas e conclua com a revisão obrigatória.

- Use NestJS com Express, Prisma e PostgreSQL. Organize o código por contexto em `src/modules` e use `src/infra` para infraestrutura compartilhada.
- Priorize os mecanismos nativos do framework e da linguagem. Introduza soluções personalizadas quando houver uma necessidade concreta que esses recursos não atendam.
- Mantenha os controllers responsáveis pela interface HTTP. Coloque regras de negócio nos services e operações de persistência em repositories concretos injetados pelo NestJS.
- Defina modelos persistidos no Prisma e mudanças de banco em `prisma/migrations`. Use datas UTC e preserve chaves, índices e restrições. Execute migrations com Prisma Migrate.
- Use identificadores técnicos em inglês, arquivos em kebab-case e JSDoc e documentação em português brasileiro. Documente responsabilidades e decisões que afetam o fluxo.
- Preserve os contratos usados pelo Baju Web. Envie tokens somente nos cookies de autenticação. Use o filtro global e AppException para mensagens públicas explicitamente controladas.
- Proteja segredos, material TLS e bases MMDB locais com as regras de versionamento. Mantenha o arquivo `.env.example` alinhado com a configuração efetiva.
- Verifique build e lint, aplique migrations e valide os fluxos HTTP afetados. Relate as verificações efetivamente executadas.
- Use Conventional Commits com tipo e escopo em inglês e descrição em português brasileiro. Publicação exige autorização.

## Organização arquitetural

- Use `config/` para configuração da aplicação, `core/` para mecanismos e contratos transversais, `infra/` para recursos técnicos reutilizáveis e `modules/` para regras e componentes de cada contexto.
- Mantenha a resolução de IP, geolocalização e dispositivo reunida em `infra/client-info/` com um único `ClientInfoModule`. Exporte apenas o que outros componentes usam, incluindo o serviço de IP consumido pelo bootstrap.
- Registre o `PasswordHasherService` no `PasswordHasherModule` em `infra/password-hasher/` e importe o módulo nos consumidores. Registre os serviços de autenticação diretamente no `AuthModule`.
- Mantenha o controller, o AuthService, o AccessTokenGuard e o AuthSessionRepository no contexto `modules/auth/`. O controller prepara a resposta HTTP. O AuthService cadastra contas sem autenticar e abre, consulta, renova e revoga sessões. O repository concentra a persistência e a rotação condicional do hash.
- Coloque AuthCookieService e AuthTokenService diretamente em `infra/auth/`. Somente o primeiro acessa os cookies do Express e define seu escopo. O segundo gera credenciais, assina o JWT e deriva o hash de renovação. Mantenha AuthToken e AuthTokens no arquivo desse serviço.
- Em `infra/auth/csrf/`, o CsrfService coordena a inicialização da pré-sessão, gera e verifica assinaturas, interpreta a expiração da pré-sessão e valida o token. O controller usa o AuthCookieService para emitir os cookies temporários quando o CsrfService retorna novos valores. O CsrfGuard verifica a origem, escolhe o contexto e disponibiliza a sessão de renovação ao controller. Mantenha os decorators de seleção de contexto em `core/decorators/`.
- Preserve consultas com curto-circuito, a validação CSRF anterior à rotação e o reaproveitamento da sessão recuperada. Evite serviços de repasse, dependências circulares e consultas repetidas.
- Use o diretório `tasks/` do contexto proprietário para tarefas periódicas. A limpeza de sessões pertence a `modules/auth/tasks/`.
- Localize guards conforme sua responsabilidade. O `AccessTokenGuard` fica em `modules/auth/guards/`, mesmo com registro global, e o decorator transversal `Public` fica em `core/decorators/`.
- Use o parser nativo do NestJS com Express e o `ValidationPipe` global. Preserve a inicialização no `main.ts` e crie módulos ou abstrações somente quando houver responsabilidade concreta de organização ou reutilização.

## Escrita em TypeScript

- Use dois espaços por nível, aspas simples, ponto e vírgula e vírgulas finais conforme o Prettier. O Prettier usa 110 colunas em autenticação, configuração e decorators, com 80 nos demais arquivos. Mantenha chamadas simples em uma linha e quebre chamadas longas com um argumento por linha e o fechamento alinhado à chamada.
- Use chaves em todas as estruturas de controle aplicáveis, incluindo `if`, `else`, `for`, `for...in`, `for...of`, `while` e `do...while`. A regra também se aplica a guard clauses. Mantenha a forma `else if` para condições encadeadas.
- Mantenha condições simples em uma linha. Em condições longas, coloque cada parte da condição em sua própria linha e alinhe o fechamento dos parênteses ao `if`.
- Agrupe declarações relacionadas e separe etapas distintas com linhas em branco. Em um fluxo com leitura, validação, processamento, persistência e retorno, use as separações que ajudam a reconhecer essas etapas.
- Agrupe imports externos, incluindo módulos nativos do Node, antes dos imports locais. Separe os dois grupos com uma linha em branco. Use `import type` para símbolos usados exclusivamente como tipo quando eles não são necessários em tempo de execução.
- Declare propriedades da classe antes do construtor. Preserve a injeção de dependências pelo construtor e use propriedades de parâmetro `private readonly` quando a dependência é apenas consumida pela classe. Organize métodos públicos por ordem do fluxo e deixe os métodos privados de apoio depois deles.
- Mantenha decorators junto à classe, método ou propriedade que descrevem. Nos métodos HTTP, siga a ordem definida na seção Decorators dos controllers. Mantenha condições e tratamento de erros explícitos, com retornos que reflitam o contrato do método.
- Use `PascalCase` em classes, tipos e interfaces, `camelCase` em métodos, propriedades e variáveis, `UPPER_SNAKE_CASE` nas constantes de módulo e `kebab-case` em arquivos. Mantenha os identificadores técnicos em inglês.

Evite condensar uma validação em uma linha:

```typescript
if (!session) throw new UnauthorizedException();
```

Use um bloco e mantenha as declarações relacionadas próximas:

```typescript
const jwtIssuer = readText(env, 'JWT_ISSUER', 'Baju.Api');
const jwtAudience = readText(env, 'JWT_AUDIENCE', 'Baju.Web');

if (!jwtIssuer.trim() || !jwtAudience.trim()) {
  throw new Error('JWT_ISSUER e JWT_AUDIENCE devem estar preenchidos.');
}
```

## JSDoc por responsabilidade

- Escreva em português brasileiro. Use uma linha para responsabilidades simples e documentação multilinha para decisões, critérios ou restrições relevantes. Documente todos os parâmetros, resultados significativos e falhas relevantes conforme a seção de JSDoc/TSDoc. Evite repetir assinaturas e narrar a implementação linha por linha.
- **Repositories.** Descreva a operação de persistência, os critérios de seleção ou modificação, os parâmetros, o resultado e particularidades como atualizações condicionais. Mantenha o JSDoc de classes e métodos independente dos fluxos e services que os chamam.
- **Services.** Contextualize o fluxo de negócio, as validações, as etapas relevantes e as restrições aplicadas. Explique parâmetros, resultados e falhas quando isso orientar o uso da operação.
- **Controllers.** Descreva a operação HTTP e os efeitos observáveis, como emissão ou remoção de cookies.
- **Guards e filters.** Documente os critérios de acesso, o que é interceptado e o tratamento dado aos dados e às falhas.
- **Infraestrutura, utilitários, configurações e DTOs.** Descreva responsabilidades técnicas, transformações, finalidade, significado dos dados e restrições. Mantenha a documentação no nível de conhecimento de cada componente.

## Nomenclatura de persistência e dependências

- Nomeie métodos de repository pela operação e pelos critérios de persistência. Use nomes como `findById`, `findByEmail` e `findByRefreshTokenHash`. Para operações específicas, use um nome que indique a alteração, como `rotateRefreshTokenHash`.
- Use nomes técnicos completos para dependências injetadas, alinhados ao tipo e à responsabilidade. Por exemplo, use `authService`, `authCookieService`, `accountsRepository`, `authSessionRepository`, `prismaService` e `configService`.

## Decorators dos controllers

- Ordene os decorators dos métodos por roteamento HTTP, configuração da resposta, segurança e validação, documentação da operação e documentação das respostas.
- Mantenha os decorators funcionais, os requisitos de autenticação, os tipos públicos e os status de resposta documentados. Siga as seções de organização dos decorators e documentação Swagger.
- Use a inferência do Swagger quando ela preservar o contrato documentado. Confira corpo, obrigatoriedade, tipos de mídia, schemas, status e segurança no OpenAPI antes de remover `ApiBody`, `ApiConsumes` ou metadados repetidos entre classe e método. Prefira os decorators do NestJS e do Swagger e reaproveite as composições existentes quando aplicáveis.

## Autenticação global

- Registre o `AccessTokenGuard` uma única vez com `APP_GUARD` no módulo de autenticação. Por padrão, todo endpoint dos controllers exige um access token válido e uma sessão vigente.
- Use `@Public()` somente nos métodos que dispensam o access token. O decorator dispensa somente o AccessTokenGuard. Mantenha o CsrfGuard global após ele, com @PreCsrf() no cadastro e no login e @RefreshCsrf() na renovação. O refresh continua validando o refresh token e sua sessão.
- Use guards específicos quando houver uma regra de acesso própria do endpoint. A proteção por access token vem do guard global.
- No OpenAPI, use o requisito global do cookie de access token. Explicite `security: []` em operações sem autenticação e use `@ApiCookieAuth(REFRESH_TOKEN_COOKIE)` nas operações que dependem do cookie de renovação.

## Tratamento de exceções

- Mantenha DTOs e exceções em arquivos separados. Use `ErrorResponseDto` com `code: ErrorCode | null` obrigatório, reservando os valores do enum para falhas específicas, e `AppException` para falhas com conteúdo público explícito e causa interna opcional.
- Use o Logger do NestJS antes de montar a resposta pública. Registre o contexto HTTP de falhas 4xx em nível de debug. Em falhas 5xx, registre em nível de erro o contexto e o tipo da falha, sem conteúdo da exceção ou da causa. Mantenha segredos, dados pessoais, detalhes de conexão e conteúdo de requisições fora das informações enviadas ao logger.
- Use JSDoc breve para decisões relevantes do filtro, como o intervalo de status aceito e o encerramento de respostas já iniciadas.
- Priorize o comportamento nativo do NestJS quando não houver um requisito explícito de personalização. Métodos HTTP sem rota registrada seguem o 404 do framework, sem fallback manual para 405.

## Formatação e validação

- Use o ESLint para regras de código, incluindo `curly`, e o Prettier para formatação. Essas convenções valem em implementações, correções e refatorações.
- Formate os arquivos afetados com Prettier. Para formatação integral, use `npm run format`. Execute `npm run lint`, `npx tsc --noEmit` e `npm run build`. Confira a coerência semântica do espaçamento, dos imports e da documentação durante a revisão.

## Nomenclatura do projeto

- Use `Baju` para o produto, `baju-api` para o backend, `baju-web` para o frontend e `baju` para o banco de dados.
- Use `Baju.Api` como emissor padrão do JWT e `Baju.Web` como público padrão. Mantenha os valores de ambiente alinhados aos valores padrão e preserve os contratos HTTP.
- Preserve referências históricas intencionais aos projetos usados na migração.

## Organização e escrita de código

Adote os princípios de Clean Code, especialmente aqueles relacionados à nomenclatura, responsabilidade única, legibilidade, formatação vertical, densidade vertical, proximidade entre conceitos e formatação horizontal.

O código deverá ser escrito de maneira que outro desenvolvedor consiga compreender o fluxo de execução de cima para baixo, sem precisar interpretar expressões excessivamente complexas ou navegar desnecessariamente entre diferentes arquivos.

### Agrupamento semântico das instruções

Agrupe instruções que fazem parte de uma mesma etapa lógica do processamento.

Utilize linhas em branco para separar etapas com diferentes responsabilidades, como obtenção de dados, validação, transformação, persistência e retorno.

**Evite:**

```typescript
const refreshToken = this.authCookieService.getRefreshToken(request);
const refreshTokenHash = this.authTokenService.hashRefreshToken(refreshToken);
const session = await this.authSessionRepository.findByRefreshTokenHash(refreshTokenHash);
if (!session) {
  throw this.invalidSession(ErrorCode.REFRESH_TOKEN_INVALID);
}
request.refreshSession = session;
return session.id;
```

**Prefira:**

```typescript
const refreshToken = this.authCookieService.getRefreshToken(request);
const refreshTokenHash = this.authTokenService.hashRefreshToken(refreshToken);

const session = await this.authSessionRepository.findByRefreshTokenHash(refreshTokenHash);

if (!session) {
  throw this.invalidSession(ErrorCode.REFRESH_TOKEN_INVALID);
}

request.refreshSession = session;

return session.id;
```

Nesse exemplo, a leitura e a transformação do token constituem uma etapa. A consulta ao banco de dados constitui outra etapa. A validação da sessão e a preparação do retorno também possuem responsabilidades próprias.

Não insira linhas em branco mecanicamente entre todas as instruções. Instruções relacionadas devem permanecer próximas.

O objetivo é criar uma organização visual que reflita a organização lógica do processamento.

### Espaçamento entre blocos de controle

Utilize espaçamento vertical para destacar estruturas de controle relevantes, como:

- `if` e `else`.
- `for` e `while`.
- `switch`.
- `try` e `catch`.
- Retornos antecipados.
- Operações assíncronas relevantes.
- Operações de persistência.

**Evite:**

```typescript
const account = await this.accountsRepository.findByEmail(email);
if (!account) {
  return null;
}
const passwordIsValid = await this.passwordHasherService.verify(password, account.passwordHash);
if (!passwordIsValid) {
  return null;
}
return account;
```

**Prefira:**

```typescript
const account = await this.accountsRepository.findByEmail(email);

if (!account) {
  return null;
}

const passwordIsValid = await this.passwordHasherService.verify(password, account.passwordHash);

if (!passwordIsValid) {
  return null;
}

return account;
```

Observe que a separação visual acompanha as etapas de obtenção da conta, validação da existência, verificação da senha e retorno.

Não insira linhas em branco imediatamente após a abertura ou antes do fechamento de blocos sem uma justificativa de legibilidade.

Mantenha estruturas relacionadas, como `if/else` e `try/catch`, visualmente conectadas.

### Variáveis intermediárias e intenção explícita

Evite passar chamadas de métodos diretamente como argumentos de outros métodos quando isso ocultar etapas importantes do processamento.

**Evite:**

```typescript
const session = await this.authService.getSessionByRefreshToken(
  this.authCookieService.getRefreshToken(request),
);
```

**Prefira:**

```typescript
const refreshToken = this.authCookieService.getRefreshToken(request);
const session = await this.authService.getSessionByRefreshToken(refreshToken);
```

Outro exemplo:

**Evite:**

```typescript
await this.authSessionRepository.rotateRefreshTokenHash(
  currentHash,
  this.authTokenService.hashRefreshToken(refreshToken.value),
  now,
  refreshToken.expiresAt,
);
```

**Prefira:**

```typescript
const nextHash = this.authTokenService.hashRefreshToken(refreshToken.value);

await this.authSessionRepository.rotateRefreshTokenHash(
  currentHash,
  nextHash,
  now,
  refreshToken.expiresAt,
);
```

A variável intermediária deve possuir um nome que descreva semanticamente seu conteúdo.

A finalidade não é criar variáveis para todas as expressões, mas tornar explícitas as etapas relevantes do processamento.

Operações triviais e facilmente compreensíveis podem permanecer diretamente nas expressões.

### Clareza nas estruturas condicionais

Evite executar consultas, operações assíncronas ou chamadas de métodos complexas diretamente dentro de condições.

**Evite:**

```typescript
if (
  (await this.authService.getSessionIdByAccessToken(request)) ||
  (await this.authService.getSessionByRefreshToken(
    this.authCookieService.getRefreshToken(request),
  ))
) {
  return;
}
```

**Prefira:**

```typescript
const accessSessionId = await this.authService.getSessionIdByAccessToken(request);

if (accessSessionId) {
  return;
}

const refreshToken = this.authCookieService.getRefreshToken(request);
const refreshSession = await this.authService.getSessionByRefreshToken(refreshToken);

if (refreshSession) {
  return;
}
```

O segundo exemplo permite compreender isoladamente cada etapa e preserva o comportamento de curto-circuito da implementação.

Não transforme uma condição de curto-circuito em múltiplas consultas obrigatórias apenas para melhorar sua aparência.

### Retornos antecipados e profundidade dos blocos

Prefira retornos antecipados quando eles reduzirem a profundidade de estruturas condicionais e tornarem o fluxo principal mais evidente.

**Evite:**

```typescript
if (token) {
  if (session) {
    if (session.id) {
      return session.id;
    }
  }
}

return null;
```

**Prefira:**

```typescript
if (!token || !session?.id) {
  return null;
}

return session.id;
```

Não introduza estruturas condicionais aninhadas quando uma validação antecipada puder expressar a mesma regra com clareza.

Não elimine blocos de controle relevantes apenas para reduzir a quantidade de linhas.

### Formatação horizontal e quebras de linha

Mantenha declarações, expressões e chamadas de métodos em uma única linha quando forem suficientemente curtas e legíveis.

**Evite quebras desnecessárias:**

```typescript
const { tokens } = await this.authService.login(
  credentials,
  request,
);

this.authCookieService.setAccessRefreshToken(
  response,
  tokens,
);
```

**Prefira:**

```typescript
const { tokens } = await this.authService.login(credentials, request);

this.authCookieService.setAccessRefreshToken(response, tokens);
```

Utilize formatação multilinha quando houver:

- Uma quantidade significativa de argumentos.
- Objetos com várias propriedades.
- Expressões extensas.
- Condições compostas que necessitem de organização visual.
- Chamadas cuja representação em uma única linha prejudique a leitura.

Exemplo de utilização adequada da formatação multilinha:

```typescript
const accessToken = this.jwtService.sign(
  {
    sub: account.id,
    email: account.email,
    sid: sessionId,
    exp: expiresAtUnix,
  },
  { noTimestamp: true },
);
```

A quebra de linha deve possuir uma justificativa visual ou estrutural.

Revise o `printWidth` do Prettier e as configurações de lint existentes caso estejam provocando fragmentações excessivas.

Não adicione comentários `prettier-ignore` indiscriminadamente para contornar a configuração do formatador.

### Organização dos decorators

Preserve a formatação multilinha e os comentários dos módulos. A regra de linha única não se aplica a `@Module()`. Nos demais casos, mantenha cada decorator em uma única linha, incluindo todos os argumentos e propriedades, independentemente do comprimento. Em classes, métodos e propriedades, use uma linha exclusiva por decorator acima da declaração. Em parâmetros, mantenha o decorator, o nome e o tipo do parâmetro na mesma linha. Preserve a ordem de aplicação.

**Incorreto**

```typescript
@ApiUnauthorizedResponse({
  type: ErrorResponseDto,
  description: 'Sessão inválida ou expirada.',
})
```

**Correto**

```typescript
@ApiUnauthorizedResponse({ type: ErrorResponseDto, description: 'Sessão inválida ou expirada.' })
```

A mesma regra vale dentro de decorators personalizados. Em `applyDecorators()`, cada chamada ocupa sua própria linha, com todos os argumentos. A composição pode ocupar várias linhas.

```typescript
return applyDecorators(
  ApiHeader({ name: CSRF_HEADER, required: true, example: 'automático', description: 'Preenchido pelo Swagger a partir do cookie ' + CSRF_TOKEN_COOKIE + '.' }),
  ApiForbiddenResponse({ type: ErrorResponseDto, description: 'Origem não permitida ou falha na validação do CSRF.' }),
);
```

**Parâmetros incorretos**

```typescript
@Req()
request: Request,
@Res({ passthrough: true })
response: Response,
```

**Parâmetros corretos**

```typescript
@Req() request: Request,
@Res({ passthrough: true }) response: Response,
```

O Prettier usa `printWidth` de 80 ou 110 colunas e pode dividir um decorator em várias linhas. Nos módulos, preserve as quebras de linha existentes. Após a formatação automática, revise os arquivos afetados e restaure a convenção antes de concluir. Não aumente a largura global para acomodar uma declaração.

### Organização estrutural dos arquivos

Mantenha os arquivos organizados de maneira previsível.

A ordem preferencial deverá ser:

1. Imports de dependências externas.
2. Imports internos do projeto.
3. Constantes.
4. Interfaces e tipos associados ao arquivo.
5. Documentação da classe.
6. Declaração da classe.
7. Propriedades.
8. Construtor.
9. Métodos públicos.
10. Métodos privados auxiliares.

Utilize linhas em branco para separar esses grupos.

Dentro das classes, organize os métodos públicos seguindo a ordem lógica das responsabilidades e dos fluxos da aplicação.

Por exemplo, no `AuthService`:

- Abertura da sessão.
- Consulta e validação.
- Renovação.
- Encerramento.
- Métodos auxiliares privados.

Mantenha auxiliares relacionados próximos ao contexto no qual são utilizados, sem prejudicar a consistência estrutural da classe.

Não crie arquivos individuais para interfaces pequenas e diretamente relacionadas a um serviço quando mantê-las junto da implementação for mais conveniente e não prejudicar a organização.

## Padrões de nomenclatura

Todos os identificadores do código deverão ser escritos em inglês.

Utilize nomes semanticamente descritivos, capazes de comunicar a finalidade da implementação sem exigir a leitura de seu conteúdo.

### Convenções gerais

- Classes, interfaces e tipos: `PascalCase`.
- Métodos, funções, variáveis e propriedades: `camelCase`.
- Constantes compartilhadas e chaves de configuração: `UPPER_SNAKE_CASE`.
- Arquivos e diretórios: `kebab-case`.
- Códigos de erro: `UPPER_SNAKE_CASE`.

Mantenha os sufixos arquiteturais existentes:

- `Service`.
- `Controller`.
- `Repository`.
- `Guard`.
- `Handler`.
- `Dto`.
- `Module`.

Não introduza prefixos ou sufixos arbitrários sem necessidade.

### Nomenclatura de métodos

Utilize verbos adequados à responsabilidade e ao comportamento do método.

| Prefixo | Responsabilidade |
|---|---|
| `get` | Obtém ou recupera um valor de um contexto conhecido. |
| `find` | Procura uma informação que pode não existir. |
| `create` | Cria uma entidade, objeto ou valor. |
| `set` | Define ou grava determinado valor. |
| `clear` | Limpa um valor ou estado existente. |
| `remove` | Remove um elemento ou registro. |
| `update` | Atualiza informações existentes. |
| `verify` | Verifica uma condição, assinatura ou evidência de integridade. |
| `validate` | Aplica regras de validação a uma operação ou informação. |
| `require` | Exige uma informação ou condição, falhando quando indisponível. |
| `is` | Representa uma verificação booleana. |
| `has` | Verifica a existência ou presença de algo. |
| `can` | Verifica a possibilidade de executar uma ação. |

Utilize esses prefixos como convenções semânticas, e não como regras mecânicas que obriguem a criar métodos adicionais.

Exemplos de nomenclaturas inadequadas e suas respectivas melhorias:

| Nome pouco descritivo | Nome recomendado |
|---|---|
| `findAccessSession` | `getSessionIdByAccessToken` |
| `verify` | `verifyContextSignature` |
| `validate` | `validateCsrfToken` |
| `preSession` | `getPreSessionId` |
| `issue` | `setCsrfToken`, quando a responsabilidade for gravar o cookie |
| `clear` | `clearPreSession`, quando a responsabilidade for limpar a pré-sessão |
| `check` | `isSessionActive`, quando retornar um booleano |

Os nomes também devem comunicar o tipo de informação retornada.

Por exemplo, existe uma diferença entre:

```typescript
getSessionIdByAccessToken(): Promise<string | null>
```

e:

```typescript
getSessionByRefreshToken(): Promise<AuthSession | null>
```

O primeiro retorna um identificador. O segundo retorna uma sessão completa. A nomenclatura deve refletir essa diferença.

Não utilize nomes que indiquem uma alteração de estado quando o método apenas realiza uma consulta.

### Nomenclatura de variáveis

Evite nomes genéricos, principalmente quando existir mais de um conceito semelhante no mesmo contexto.

**Evite:**

```typescript
const token = this.authCookieService.getRefreshToken(request);
const hash = this.authTokenService.hashRefreshToken(token);
const result = await this.authSessionRepository.findByRefreshTokenHash(hash);
```

**Prefira:**

```typescript
const refreshToken = this.authCookieService.getRefreshToken(request);
const refreshTokenHash = this.authTokenService.hashRefreshToken(refreshToken);
const session = await this.authSessionRepository.findByRefreshTokenHash(refreshTokenHash);
```

Outros exemplos:

| Nome genérico | Nome descritivo |
|---|---|
| `id` | `sessionId` |
| `id` | `preSessionId` |
| `token` | `accessToken` |
| `token` | `csrfToken` |
| `context` | `csrfContextId`, quando representar um identificador |
| `expires` | `expiresAt` |
| `expires` | `preSessionExpiresAt` |
| `hash` | `refreshTokenHash` |
| `result` | `session` |

Nomes curtos continuam aceitáveis quando seu significado for inequívoco dentro de um contexto pequeno.

Não utilize abreviações obscuras ou nomenclaturas excessivamente extensas.

## Padrão obrigatório de documentação JSDoc/TSDoc

Toda documentação deverá ser escrita em português brasileiro, mantendo os identificadores em inglês.

A documentação não deve apenas descrever superficialmente o que determinada instrução faz. Ela precisa contextualizar a responsabilidade da implementação e sua participação no fluxo da aplicação.

Adote o padrão JSDoc/TSDoc utilizado em TypeScript, equivalente ao estilo de documentação JavaDoc.

### Documentação das operações e respostas no Swagger

Escreva em português brasileiro, com frases curtas e precisas. Use o mesmo termo para o mesmo conceito em todos os endpoints. Descreva o que o consumidor precisa enviar e o que pode receber. Omita detalhes internos, como nomes de serviços, consultas e etapas de persistência, quando não afetarem o contrato.

#### Operações

Use o campo `summary` de `@ApiOperation` para apresentar a finalidade do endpoint em uma frase iniciada por um verbo. Deixe as condições de sucesso e falha para os decorators de resposta.

**Incorreto**

```typescript
@ApiOperation({ summary: 'Executa o método logout do AuthService.' })
```

**Correto**

```typescript
@ApiOperation({ summary: 'Encerra a sessão e remove os cookies.' })
```

#### Respostas

Confira o controller, a validação da requisição, os guards, os serviços e o filtro global. Documente o sucesso e os erros possíveis com os decorators correspondentes aos respectivos status HTTP. Explique em `description` o resultado da operação ou a condição que causa o erro. Para respostas sem conteúdo, descreva o resultado sem indicar um corpo.

Use `type: ErrorResponseDto` nos erros. O campo `code` identifica uma falha específica no corpo da resposta e pode ser nulo. Nunca use um código como descrição nem o concatene com uma mensagem.

**Incorreto**

```typescript
@ApiUnauthorizedResponse({ type: ErrorResponseDto, description: ErrorCode.ACCESS_TOKEN_INVALID })
@ApiForbiddenResponse({ type: ErrorResponseDto, description: ErrorCode.CSRF_TOKEN_INVALID + ' — Origem não permitida.' })
```

**Correto para a consulta de sessão**

```typescript
@ApiNoContentResponse({ description: 'Sessão ativa confirmada.' })
@ApiUnauthorizedResponse({ type: ErrorResponseDto, description: 'Token de acesso inválido ou sessão inativa.' })
```

**Correto para uma escrita protegida por CSRF**

```typescript
@ApiForbiddenResponse({ type: ErrorResponseDto, description: 'Origem não permitida ou falha na validação do CSRF.' })
```

O `CsrfGuard` libera as requisições `GET` antes de validar a origem e o token. Não copie a resposta 403 das escritas para as leituras sem verificar se existe outra causa de recusa.

#### Reaproveitamento e simplicidade

Ao revisar descrições, preserve a estrutura existente. Se o DTO já explicar o contrato, dispense exemplos extensos, constantes auxiliares e estruturas adicionais. Quando um exemplo for indispensável, centralize-o fora do controller e preserve os campos e valores nulos do contrato.

Compartilhe documentação quando houver repetição real. Por exemplo, `@ApiCsrf()` reúne o cabeçalho obrigatório e a resposta 403 para cadastro, login, renovação e logout. Nos métodos que o utilizam, evite repetir esses metadados. Declare uma resposta no nível da classe somente se ela se aplicar a todas as operações do controller. Não crie abstrações para necessidades futuras.

Confira no OpenAPI gerado os status, os schemas, os cabeçalhos e os requisitos de segurança de cada operação.

### Responsabilidade, contexto e manutenção

Use JSDoc (`/** ... */`) em português brasileiro e mantenha os identificadores em inglês. Ao criar ou alterar um elemento, revise também a documentação dos consumidores afetados. Confira as descrições com os retornos, os erros e os efeitos observáveis da implementação atual.

- Documente classes, interfaces, tipos, propriedades, constantes e decorators relevantes. Explique o significado do dado ou metadado e quem o utiliza. Distinga a seleção de uma regra por um decorator da aplicação dessa regra pelo guard.
- Documente funções, construtores, métodos públicos e métodos privados relevantes. Explique a responsabilidade e, quando necessário, a etapa do fluxo, as condições que mudam o resultado e os efeitos sobre o estado.
- Use uma linha para elementos simples quando suficiente. Em fluxos mais complexos, separe os parágrafos quando mudar o contexto. Ajuste a extensão à complexidade, sem contagem mínima ou máxima de linhas.
- Separe a descrição da primeira tag JSDoc com uma linha em branco. Use `@param` para cada parâmetro, inclusive os opcionais. Descreva o significado do valor, sem repetir o tipo declarado.
- Use `@returns` para resultados significativos, inclusive os assíncronos. Diferencie `null`, `undefined` e valores booleanos conforme o contrato real. Omita a tag em `void` e `Promise<void>` sem resultado útil.
- Use `@throws` para falhas relevantes lançadas ou propagadas. Indique o tipo quando conhecido e explique a condição. Diferencie uma rejeição prevista de uma falha de infraestrutura.
- Evite descrições superficiais, redundantes ou prolixas, a tradução da assinatura e a narração linha por linha. Registre decisões que ajudem o leitor a usar o elemento corretamente.

Um exemplo insuficiente para a validação da pré-sessão seria `/** Valida o identificador. */`. Prefira explicar em que momento a decisão afeta o login.

```typescript
/**
 * Verifica se a pré-sessão pode ser reutilizada na inicialização
 * ou aceita como contexto CSRF do login.
 *
 * @param preSessionId Identificador assinado recebido no cookie temporário.
 * @returns true se a assinatura e o prazo forem válidos. Retorna false
 *   se o identificador estiver ausente, adulterado, malformado ou vencido.
 */
validatePreSessionId(preSessionId: string | undefined): boolean {
  // Implementação omitida.
}
```

### Documentação de classes

A documentação de uma classe deverá explicar:

- Sua responsabilidade principal.
- Qual mecanismo ou funcionalidade ela implementa.
- Como participa da arquitetura e dos fluxos da aplicação.
- Os limites de sua responsabilidade, quando relevantes.

**Evite:**

```typescript
/** Serviço de autenticação. */
@Injectable()
export class AuthService {}
```

**Prefira:**

```typescript
/**
 * Coordena os fluxos de autenticação e gerenciamento das sessões.
 *
 * Responsável por validar credenciais, estabelecer novas sessões,
 * consultar sua vigência, coordenar a renovação dos tokens e
 * revogar sessões autenticadas.
 *
 * Delega a geração de tokens e a manipulação de cookies aos
 * respectivos serviços de infraestrutura.
 */
@Injectable()
export class AuthService {}
```

Não atribua responsabilidades na documentação que não correspondam à implementação real.

### Documentação de métodos

A documentação de métodos deverá descrever:

1. A responsabilidade do método.
2. Sua participação no fluxo.
3. Os parâmetros recebidos.
4. O valor retornado.
5. As exceções relevantes que podem ser propagadas.

**Exemplo inadequado:**

```typescript
/** Consulta o JWT e a sessão sem tratar falhas de infraestrutura como rejeições. */
async getSessionIdByAccessToken(request: Request): Promise<string | null> {
  // Implementação.
}
```

**Exemplo adequado:**

```typescript
/**
 * Identifica a sessão autenticada pelo access token da requisição.
 *
 * Valida a integridade e a vigência do JWT, identifica a sessão
 * correspondente e consulta sua situação na base de dados.
 *
 * Utilizado pelo AccessTokenGuard para autorizar o acesso às rotas
 * protegidas e pelos fluxos que precisam identificar uma sessão ativa.
 *
 * @param request Requisição HTTP que contém o cookie de autenticação.
 * @returns Identificador da sessão válida ou null quando não for encontrada
 * uma sessão autenticada vigente.
 * @throws Erros de infraestrutura que impeçam a consulta da sessão.
 */
async getSessionIdByAccessToken(request: Request): Promise<string | null> {
  // Implementação.
}
```

Outro exemplo:

```typescript
/**
 * Localiza a sessão associada ao refresh token apresentado.
 *
 * Gera o hash do token recebido e consulta a sessão correspondente,
 * verificando sua revogação, a validade do refresh token e o limite
 * absoluto de expiração da sessão.
 *
 * Utilizado na identificação de sessões recuperáveis durante os
 * fluxos de inicialização e renovação da autenticação.
 *
 * @param refreshToken Token de renovação recebido através do cookie.
 * @returns Sessão recuperável ou null quando o token não estiver associado
 * a uma sessão vigente.
 * @throws Erros de infraestrutura que impeçam a consulta ao banco de dados.
 */
async getSessionByRefreshToken(refreshToken: string): Promise<AuthSession | null> {
  // Implementação.
}
```

Exemplo relacionado à proteção CSRF:

```typescript
/**
 * Valida o token CSRF apresentado em uma operação protegida.
 *
 * Confere sua assinatura criptográfica utilizando o contexto esperado
 * e verifica a correspondência entre os tokens recebidos pelo cookie
 * e pelo cabeçalho HTTP.
 *
 * Utilizado pelo CsrfGuard antes da execução das operações que
 * modificam o estado da aplicação.
 *
 * @param csrfToken Token recebido através do cookie XSRF-TOKEN.
 * @param headerToken Token apresentado no cabeçalho X-XSRF-TOKEN.
 * @param csrfContextId Identificador da sessão ou pré-sessão correspondente.
 * @throws {AppException} O token está ausente, é inválido ou não corresponde
 * ao contexto esperado.
 */
validateCsrfToken(
  csrfToken: string | undefined,
  headerToken: string | undefined,
  csrfContextId: string | undefined,
): void {
  // Implementação.
}
```

As assinaturas apresentadas são referências de documentação e legibilidade. Adapte-as às responsabilidades e aos tipos efetivamente utilizados.

### Documentação dos parâmetros, retornos e exceções

Utilize `@param` para todos os parâmetros dos métodos documentados, incluindo os públicos e os privados.

A descrição deverá explicar o significado do argumento e sua finalidade, sem apenas repetir seu tipo.

**Evite:**

```typescript
/**
 * @param request Request.
 * @param token Token.
 * @returns Sessão.
 */
```

**Prefira:**

```typescript
/**
 * Consulta a sessão de renovação sem substituir a credencial apresentada.
 *
 * @param refreshToken Credencial recebida no cookie de renovação.
 * @returns Sessão recuperável ou null se a credencial estiver ausente,
 *   for inválida ou identificar uma sessão inativa.
 */
```

Utilize `@returns` para métodos que retornem valores, incluindo:

- Objetos.
- Identificadores.
- Valores booleanos.
- Valores opcionais.
- Resultados assíncronos.
- Coleções.

Explique o significado de retornos como `null`, `undefined`, `true` ou `false`.

Utilize `@throws` para documentar exceções intencionais e falhas relevantes que façam parte do contrato do método.

Não invente exceções que a implementação não lança.

Métodos que retornam `void` não precisam de um `@returns` redundante.

### Documentação de interfaces e propriedades

Documente interfaces e tipos que representam contratos relevantes da aplicação.

Também documente suas propriedades, explicando a informação representada e sua finalidade.

Exemplo:

```typescript
/**
 * Representa um token de autenticação emitido pela API.
 *
 * Utilizado internamente para transportar o valor do token
 * e sua validade até a configuração do cookie correspondente.
 */
export interface AuthToken {
  /** Valor do token a ser armazenado no cookie de autenticação. */
  value: string;

  /** Data UTC em que o token deixa de ser considerado válido. */
  expiresAt: Date;
}

/**
 * Agrupa os tokens de autenticação emitidos no estabelecimento
 * ou na renovação de uma sessão.
 *
 * Destinado exclusivamente ao consumo interno da API, sem
 * exposição dos valores dos tokens no corpo da resposta HTTP.
 */
export interface AuthTokens {
  /** Token utilizado para autenticar as requisições protegidas. */
  accessToken: AuthToken;

  /** Token utilizado para renovar a sessão autenticada. */
  refreshToken: AuthToken;
}
```

A documentação deve comunicar o significado do contrato, e não apenas repetir os nomes das propriedades.

### Documentação de métodos privados

Documente métodos privados quando suas responsabilidades envolverem regras de negócio, mecanismos de segurança, cálculos de validade ou operações cuja finalidade não seja imediatamente evidente.

Não é necessário criar comentários extensos para auxiliares triviais.

Exemplo:

```typescript
/**
 * Calcula a expiração deslizante do refresh token, respeitando
 * o limite absoluto de validade da sessão autenticada.
 *
 * Utilizado na abertura e na renovação de sessões para impedir
 * que novos tokens ultrapassem a duração máxima permitida.
 *
 * @param now Data UTC utilizada como referência para a renovação.
 * @param absoluteExpiresAt Limite absoluto de validade da sessão.
 * @returns Data de expiração permitida para o refresh token.
 */
private getRefreshExpiration(now: Date, absoluteExpiresAt: Date): Date {
  // Implementação.
}
```

### Comentários internos

Utilize comentários internos para explicar decisões não evidentes, restrições técnicas, regras de segurança e comportamentos específicos.

Não utilize comentários para repetir literalmente as instruções do código.

**Evite:**

```typescript
// Obtém o refresh token.
const refreshToken = this.authCookieService.getRefreshToken(request);
```

**Prefira comentários que expliquem uma decisão relevante:**

```typescript
// A consulta não altera o hash atual, pois a rotação somente
// poderá ocorrer após a validação do token CSRF.
const session = await this.authService.getSessionByRefreshToken(refreshToken);
```

Sempre que possível, utilize a própria nomenclatura para tornar o código autoexplicativo.

Os comentários devem complementar um código legível, e não compensar nomes inadequados ou uma organização ruim.

## Registro permanente das diretrizes e atualização dos arquivos Markdown

As diretrizes e os exemplos deste arquivo são permanentes. Cabe a cada agente responsável por alterações no projeto seguir estas etapas.

1. Consultar as convenções do projeto antes de iniciar uma tarefa.
2. Respeitar os padrões arquiteturais existentes.
3. Utilizar nomenclaturas explícitas e semanticamente corretas.
4. Organizar o código por etapas e responsabilidades.
5. Evitar chamadas aninhadas que ocultem operações relevantes.
6. Utilizar espaçamento vertical criterioso.
7. Evitar quebras de linha desnecessárias.
8. Documentar adequadamente os contratos e implementações.
9. Revisar essas características antes de concluir qualquer alteração.
10. Manter os arquivos Markdown coerentes com a implementação atual.

Atualize o `README.md` sempre que a arquitetura ou os fluxos de autenticação, gerenciamento de sessão e proteção CSRF mudarem.

As convenções de escrita deverão permanecer centralizadas no `AGENTS.md`, evitando duplicação desnecessária de conteúdo no README.

## Checklist obrigatório de revisão

Antes de concluir qualquer implementação, verifique:

- As responsabilidades estão claramente separadas?
- Existem serviços ou métodos intermediários desnecessários?
- Os nomes dos métodos descrevem corretamente suas operações?
- Os nomes das variáveis representam os valores armazenados?
- O código pode ser compreendido de cima para baixo?
- As instruções relacionadas estão agrupadas?
- As etapas logicamente diferentes estão separadas visualmente?
- Existem chamadas aninhadas que prejudicam a leitura?
- Existem quebras de linha desnecessárias?
- A formatação dos módulos foi preservada? Os demais decorators ocupam uma linha e os de parâmetros permanecem junto aos respectivos parâmetros? As descrições do Swagger são concisas, reutilizam a documentação comum e refletem as respostas reais?
- As assinaturas e contratos importantes estão documentados?
- Os parâmetros, retornos e exceções estão corretamente descritos?
- A documentação explica a participação da implementação no fluxo?
- A documentação Markdown corresponde ao comportamento atual do código?
- Alguma alteração introduziu consultas, abstrações ou dependências desnecessárias?

Corrija as inadequações encontradas antes de finalizar a tarefa.

O atendimento dessas convenções será considerado um requisito de qualidade da implementação, e não uma melhoria opcional.
