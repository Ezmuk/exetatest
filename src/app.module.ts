import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { SequelizeModule } from '@nestjs/sequelize';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';

import { AuthModule } from './auth/auth.module';
import { EmailModule } from './email/email.module';
import { SectionsModule } from './sections/sections.module';
import { UsersModule } from './users/users.module';
import { ItemModule } from './item/item.module';
import { ItemCourseModule } from './item-course/item-course.module';
import { ItemQuestionModule } from './item-question/item-question.module';
import { CourseModule } from './course/course.module';
import { LevelModule } from './level/level.module';
import { ModeleModule } from './modele/modele.module';
import { QuestionModule } from './question/question.module';
import { User } from './models/user.model';
import { Otp } from './models/otp.model';
import { RefreshToken } from './models/refresh-token.model';
import { SyncEvent } from './models/sync-event.model';
import { SyncMutation } from './models/sync-mutation.model';
import { SyncRecord } from './models/sync-record.model';
import { Item } from './models/item.model';
import { ItemCourse } from './models/item-course.model';
import { ItemQuestion } from './models/item-question.model';
import { Section } from './models/section.model';
import { Course } from './models/course.model';
import { Level } from './models/level.model';
import { Modele } from './models/modele.model';
import { Question } from './models/question.model';
import { EmailSuppression } from './models/email-suppression.model';
import { WebhookEvent } from './models/webhook-event.model';
import { ActivityStreakInterceptor } from './common/interceptors/activity-streak.interceptor';
import { QuestionResponse } from './models/question-response.model';
import { Revision } from './models/revision.model';
import { RevisionQuestion } from './models/revision-question.model';
import { GameSession } from './models/game-session.model';
import { GamePlayer } from './models/game-player.model';
import { PlayerAnswer } from './models/player-answer.model';
import { GameModule } from './game/game.module';
import { SyncModule } from './sync/sync.module';
import { RevisionModule } from './revision/revision.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => [
        {
          ttl: configService.get<number>('THROTTLE_TTL', 60000),
          limit: configService.get<number>('THROTTLE_LIMIT', 100),
        },
      ],
      inject: [ConfigService],
    }),
    SequelizeModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => {
        const isProduction =
          configService.get<string>('NODE_ENV') === 'production';
        const synchronize = configService.get<string>('DB_SYNCHRONIZE');
        const shouldSynchronize = synchronize
          ? synchronize === 'true'
          : !isProduction;

        return {
          dialect: 'postgres',
          host: configService.get<string>('DB_HOST'),
          port: configService.get<number>('DB_PORT'),
          username: configService.get<string>('DB_USER'),
          password: configService.get<string>('DB_PASS'),
          database: configService.get<string>('DB_NAME'),
          dialectOptions: {
            ssl: {
              require: true,
              rejectUnauthorized: false,
            },
          },
          autoLoadModels: true,
          synchronize: shouldSynchronize,
          logging:
            configService.get<string>('NODE_ENV') === 'development'
              ? console.log
              : false,
        };
      },
      inject: [ConfigService],
    }),
    SequelizeModule.forFeature([
      User,
      Otp,
      RefreshToken,
      SyncEvent,
      SyncMutation,
      SyncRecord,
      Item,
      ItemCourse,
      ItemQuestion,
      Section,
      Course,
      Level,
      Modele,
      Question,
      EmailSuppression,
      WebhookEvent,
      QuestionResponse,
      Revision,
      RevisionQuestion,
      GameSession,
      GamePlayer,
      PlayerAnswer,
    ]),
    EmailModule,
    AuthModule,
    SectionsModule,
    UsersModule,
    ItemModule,
    ItemCourseModule,
    ItemQuestionModule,
    GameModule,
    CourseModule,
    LevelModule,
    ModeleModule,
    QuestionModule,
    SyncModule,
    RevisionModule,
  ],
  controllers: [],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ActivityStreakInterceptor,
    },
  ],
})
export class AppModule {}
