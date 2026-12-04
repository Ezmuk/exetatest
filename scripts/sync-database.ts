import 'dotenv/config';
import { Sequelize } from 'sequelize-typescript';
import { User } from '../src/models/user.model';
import { Otp } from '../src/models/otp.model';
import { Item } from '../src/models/item.model';
import { ItemCourse } from '../src/models/item-course.model';
import { ItemQuestion } from '../src/models/item-question.model';
import { Section } from '../src/models/section.model';
import { Course } from '../src/models/course.model';
import { Level } from '../src/models/level.model';
import { Modele } from '../src/models/modele.model';
import { Question } from '../src/models/question.model';
import { QuestionResponse } from '../src/models/question-response.model';
import { Revision } from '../src/models/revision.model';
import { RevisionQuestion } from '../src/models/revision-question.model';
import { GameSession } from '../src/models/game-session.model';
import { GamePlayer } from '../src/models/game-player.model';
import { PlayerAnswer } from '../src/models/player-answer.model';
import { EmailSuppression } from '../src/models/email-suppression.model';
import { WebhookEvent } from '../src/models/webhook-event.model';
import { RefreshToken } from '../src/models/refresh-token.model';
import { SyncEvent } from '../src/models/sync-event.model';
import { SyncMutation } from '../src/models/sync-mutation.model';
import { SyncRecord } from '../src/models/sync-record.model';

async function main() {
  const sequelize = new Sequelize({
    dialect: 'postgres',
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    username: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    models: [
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
      QuestionResponse,
      Revision,
      RevisionQuestion,
      GameSession,
      GamePlayer,
      PlayerAnswer,
      EmailSuppression,
      WebhookEvent,
    ],
    dialectOptions: {
      ssl: {
        require: true,
        rejectUnauthorized: false,
      },
    },
    logging: console.log,
  });

  await sequelize.authenticate();
  // eslint-disable-next-line no-console
  console.log(
    'Connected. Running sync({ alter: true }) for all registered models...',
  );

  await sequelize.sync({ alter: true });

  // eslint-disable-next-line no-console
  console.log('Database schema synced successfully.');
  await sequelize.close();
}

main().catch(async (err) => {
  // eslint-disable-next-line no-console
  console.error('Sync failed:', err);
  process.exitCode = 1;
});
