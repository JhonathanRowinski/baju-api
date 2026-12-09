# Convenções da Baju API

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
- Registre o `PasswordHasherService` no `PasswordHasherModule` em `infra/password-hasher/` e importe o módulo nos consumidores. Mantenha `AuthService`, `AuthCookieService` e `AuthTokenService` em `modules/auth/services/`, registrados diretamente no `AuthModule`.
- Use o diretório `jobs/` do contexto proprietário para tarefas periódicas. A limpeza de sessões pertence a `modules/auth/jobs/`.
- Localize guards conforme sua responsabilidade. O `AccessTokenGuard` fica em `modules/auth/guards/`, mesmo com registro global, e o decorator transversal `Public` fica em `core/decorators/`.
- Use o parser nativo do NestJS com Express e o `ValidationPipe` global. Preserve a inicialização no `main.ts` e crie módulos ou abstrações somente quando houver responsabilidade concreta de organização ou reutilização.

## Escrita em TypeScript

- Use dois espaços por nível, aspas simples, ponto e vírgula e vírgulas finais conforme o Prettier. O comprimento configurado é de 80 colunas. Mantenha chamadas simples em uma linha e quebre chamadas longas com um argumento por linha e o fechamento alinhado à chamada.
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

- Escreva em português brasileiro. Use uma linha para responsabilidades simples e documentação multilinha para decisões, critérios ou restrições relevantes. Use `@param`, `@returns` e `@throws` quando ajudarem a entender dados, resultados ou exceções intencionais. Evite repetir assinaturas e narrar a implementação linha por linha.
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
- Mantenha os decorators funcionais, os requisitos de autenticação, os tipos públicos e os status de resposta documentados. Use descrições quando acrescentarem informação e mantenha declarações simples em uma linha conforme o Prettier.
- Use a inferência do Swagger quando ela preservar o contrato documentado. Confira corpo, obrigatoriedade, tipos de mídia, schemas, status e segurança no OpenAPI antes de remover `ApiBody`, `ApiConsumes` ou metadados repetidos entre classe e método. Use os decorators do NestJS e do Swagger diretamente.

## Autenticação global

- Registre o `AccessTokenGuard` uma única vez com `APP_GUARD` no módulo de autenticação. Por padrão, todo endpoint dos controllers exige um access token válido e uma sessão vigente.
- Use `@Public()` somente nos métodos que dispensam o access token. O decorator libera apenas o guard global. O refresh continua validando o refresh token e sua sessão.
- Use guards específicos quando houver uma regra de acesso própria do endpoint. A proteção por access token vem do guard global.
- No OpenAPI, use o requisito global do cookie de access token. Explicite `security: []` em operações sem autenticação e use `@ApiCookieAuth('refresh_token')` nas operações que dependem do cookie de renovação.

## Tratamento de exceções

- Mantenha DTOs e exceções em arquivos separados. Use `ErrorResponseDto` para o contrato HTTP e `AppException` para falhas com conteúdo público explícito e causa interna opcional.
- Registre falhas internas com o Logger do NestJS antes de montar a resposta pública. Use campos seguros como status, método, padrão da rota e tipos da exceção e da causa. Inclua mensagens ou stacks quando forem seguros para registro. Mantenha segredos, dados pessoais, detalhes de conexão e conteúdo de requisições fora dos logs.
- Use JSDoc breve para decisões relevantes do filtro, como o intervalo de status aceito e o encerramento de respostas já iniciadas.
- Priorize o comportamento nativo do NestJS quando não houver um requisito explícito de personalização. Métodos HTTP sem rota registrada seguem o 404 do framework, sem fallback manual para 405.

## Formatação e validação

- Use o ESLint para regras de código, incluindo `curly`, e o Prettier para formatação. Essas convenções valem em implementações, correções e refatorações.
- Execute `npm run format`, `npm run lint` e `npm run build`. Confira a coerência semântica do espaçamento, dos imports e da documentação durante a revisão.

## Nomenclatura do projeto

- Use `Baju` para o produto, `baju-api` para o backend, `baju-web` para o frontend e `baju` para o banco de dados.
- Use `Baju.Api` como emissor padrão do JWT e `Baju.Web` como público padrão. Mantenha os valores de ambiente alinhados aos valores padrão e preserve os contratos HTTP.
- Preserve referências históricas intencionais aos projetos usados na migração.
