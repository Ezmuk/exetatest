import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import { join } from 'path';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { getAllowedOrigins } from './common/constants/allowed-origins';
import { AppSocketIoAdapter } from './common/adapters/app-socket-io.adapter';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    abortOnError: false,
    rawBody: true,
  });
  const port = Number(process.env.PORT ?? 9080);
  const host = process.env.HOST ?? '0.0.0.0';
  const isProduction = process.env.NODE_ENV === 'production';
  const enableSwagger = process.env.ENABLE_SWAGGER === 'true' || !isProduction;

  // Correct client IP behind Render / reverse proxies
  app.set('trust proxy', 1);

  // Enable compression middleware
  app.use(compression());

  // Logo and email assets (absolute URLs used in React Email templates)
  app.useStaticAssets(join(__dirname, 'email', 'templates', 'static'), {
    prefix: '/email-assets',
  });

  // Set global prefix for routes
  app.setGlobalPrefix('api');

  // Enable CORS for approved application origins
  const configService = app.get(ConfigService);
  const frontendUrl = configService.get<string>('FRONTEND_URL');
  const webUrl = configService.get<string>('WEB_URL');
  const corsOrigins = getAllowedOrigins(frontendUrl, webUrl);
  app.useWebSocketAdapter(new AppSocketIoAdapter(app, corsOrigins));
  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    allowedHeaders:
      'Content-Type, Accept, Authorization, X-Timezone-Offset-Minutes',
  });
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  if (enableSwagger) {
    const config = new DocumentBuilder()
      .setTitle('EXETATEST')
      .setDescription(
        'API for EXETATEST. Google sign-in uses GET /api/auth/authorize, GET /api/auth/callback, and POST /api/auth/token; authenticated requests use Bearer JWTs. Live quiz sessions use REST endpoints under /api/games and the Socket.IO namespace /games. The host connects with auth: { token }, then emits game:join with { pin_code }; players emit game:join with { pin_code, player_id } returned by POST /api/games/join. Listen for game:joined, game:started, game:player-joined, game:question, game:leaderboard, and game:ended. Submit answers with POST /api/games/{gameSessionId}/answers.',
      )
      .setVersion('1.0')
      .addBearerAuth(
        {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          name: 'JWT',
          description: 'Enter JWT token',
          in: 'header',
        },
        'JWT-auth',
      )
      .build();

    const document = SwaggerModule.createDocument(app, config, {
      ignoreGlobalPrefix: false,
    });

    SwaggerModule.setup('/', app, document);
  } else {
    logger.log('Swagger is disabled in production startup');
  }

  process.on('unhandledRejection', (reason) => {
    logger.error(
      'Unhandled promise rejection',
      reason instanceof Error ? reason.stack : String(reason),
    );
  });

  process.on('uncaughtException', (error) => {
    logger.error('Uncaught exception', error.stack);
  });

  await app.listen(port ?? 3000, host ?? '0.0.0.0');
  logger.log(`Server running on http://${host}:${port}`);
}
void bootstrap().catch((error: unknown) => {
  const logger = new Logger('Bootstrap');
  logger.error(
    'Application bootstrap failed',
    error instanceof Error ? error.stack : String(error),
  );
});
