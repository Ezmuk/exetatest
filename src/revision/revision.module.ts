import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AuthModule } from '../auth/auth.module';
import { Question } from '../models/question.model';
import { QuestionResponse } from '../models/question-response.model';
import { Revision } from '../models/revision.model';
import { RevisionQuestion } from '../models/revision-question.model';
import { RevisionController } from './revision.controller';
import { RevisionService } from './revision.service';

@Module({
  imports: [
    AuthModule,
    SequelizeModule.forFeature([
      Revision,
      RevisionQuestion,
      Question,
      QuestionResponse,
    ]),
  ],
  controllers: [RevisionController],
  providers: [RevisionService],
})
export class RevisionModule {}
