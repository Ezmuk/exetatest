import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize';
import { Question } from '../models/question.model';
import { QuestionResponse } from '../models/question-response.model';
import { Revision } from '../models/revision.model';
import { RevisionQuestion } from '../models/revision-question.model';
import { CreateRevisionDto } from './dto/create-revision.dto';

@Injectable()
export class RevisionService {
  constructor(
    @InjectModel(Revision)
    private readonly revisionModel: typeof Revision,
    @InjectModel(RevisionQuestion)
    private readonly revisionQuestionModel: typeof RevisionQuestion,
    @InjectModel(Question)
    private readonly questionModel: typeof Question,
    @InjectModel(QuestionResponse)
    private readonly questionResponseModel: typeof QuestionResponse,
    @InjectConnection()
    private readonly sequelize: Sequelize,
  ) {}

  async create(
    userId: string,
    dto: CreateRevisionDto,
  ): Promise<{ id: string }> {
    const title = dto.title.trim();
    if (!title) {
      throw new BadRequestException('Revision title is required');
    }

    const questions = dto.questions.map((question) => {
      const text = question.question.trim();
      const options = question.options.map((option) => option.trim());
      if (!text || options.some((option) => !option)) {
        throw new BadRequestException(
          'Each revision question and option must contain text',
        );
      }
      if (
        question.correct_option_index < 0 ||
        question.correct_option_index >= options.length
      ) {
        throw new BadRequestException(
          'correct_option_index must refer to an existing option',
        );
      }

      return {
        text,
        options,
        correctOptionIndex: question.correct_option_index,
        timeLimit: question.time_limit_seconds,
      };
    });

    const revision = await this.sequelize.transaction(async (transaction) => {
      const createdRevision = await this.revisionModel.create(
        { user_id: userId, title },
        { transaction },
      );

      for (const [index, question] of questions.entries()) {
        const createdQuestion = await this.questionModel.create(
          { text: question.text, time_limit: question.timeLimit },
          { transaction },
        );

        await this.questionResponseModel.bulkCreate(
          question.options.map((option_text, optionIndex) => ({
            question_id: createdQuestion.id,
            option_text,
            is_correct: optionIndex === question.correctOptionIndex,
          })),
          { transaction },
        );

        await this.revisionQuestionModel.create(
          {
            revision_id: createdRevision.id,
            question_id: createdQuestion.id,
            question_order: index + 1,
            time_limit: question.timeLimit,
          },
          { transaction },
        );
      }

      return createdRevision;
    });

    return { id: revision.id };
  }
}
