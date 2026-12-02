import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getConnectionToken, getModelToken } from '@nestjs/sequelize';
import { Question } from '../models/question.model';
import { QuestionResponse } from '../models/question-response.model';
import { Revision } from '../models/revision.model';
import { RevisionQuestion } from '../models/revision-question.model';
import { CreateRevisionDto } from './dto/create-revision.dto';
import { RevisionService } from './revision.service';

describe('RevisionService.create', () => {
  let service: RevisionService;
  let testingModule: TestingModule;

  const transaction = {};
  const revisionModel = {
    create: jest.fn().mockResolvedValue({ id: 'revision-id' }),
  };
  const revisionQuestionModel = { create: jest.fn() };
  const questionModel = {
    create: jest
      .fn()
      .mockResolvedValueOnce({ id: 'question-1' })
      .mockResolvedValueOnce({ id: 'question-2' }),
  };
  const questionResponseModel = { bulkCreate: jest.fn() };
  const sequelize = {
    transaction: jest.fn(
      async <T>(callback: (value: typeof transaction) => Promise<T>) =>
        callback(transaction),
    ),
  };

  beforeEach(async () => {
    testingModule = await Test.createTestingModule({
      providers: [
        RevisionService,
        { provide: getModelToken(Revision), useValue: revisionModel },
        {
          provide: getModelToken(RevisionQuestion),
          useValue: revisionQuestionModel,
        },
        { provide: getModelToken(Question), useValue: questionModel },
        {
          provide: getModelToken(QuestionResponse),
          useValue: questionResponseModel,
        },
        { provide: getConnectionToken(), useValue: sequelize },
      ],
    }).compile();
    service = testingModule.get(RevisionService);
  });

  afterEach(async () => {
    jest.clearAllMocks();
    await testingModule.close();
  });

  it('creates ordered server questions and response rows transactionally', async () => {
    const dto: CreateRevisionDto = {
      title: '  Revision title  ',
      questions: [
        {
          question: ' First question ',
          options: [' Correct ', ' Wrong '],
          correct_option_index: 0,
          time_limit_seconds: 30,
        },
        {
          question: 'Second question',
          options: ['Wrong', 'Correct'],
          correct_option_index: 1,
          time_limit_seconds: 45,
        },
      ],
    };

    await expect(service.create('user-id', dto)).resolves.toEqual({
      id: 'revision-id',
    });

    expect(revisionModel.create).toHaveBeenCalledWith(
      { user_id: 'user-id', title: 'Revision title' },
      { transaction },
    );
    expect(questionModel.create).toHaveBeenNthCalledWith(
      1,
      { text: 'First question', time_limit: 30 },
      { transaction },
    );
    expect(questionResponseModel.bulkCreate).toHaveBeenNthCalledWith(
      1,
      [
        {
          question_id: 'question-1',
          option_text: 'Correct',
          is_correct: true,
        },
        {
          question_id: 'question-1',
          option_text: 'Wrong',
          is_correct: false,
        },
      ],
      { transaction },
    );
    expect(revisionQuestionModel.create).toHaveBeenNthCalledWith(
      2,
      {
        revision_id: 'revision-id',
        question_id: 'question-2',
        question_order: 2,
        time_limit: 45,
      },
      { transaction },
    );
  });

  it('rejects a correct option index outside the choices', async () => {
    const dto: CreateRevisionDto = {
      title: 'Revision title',
      questions: [
        {
          question: 'Question',
          options: ['Only option', 'Another option'],
          correct_option_index: 2,
          time_limit_seconds: 30,
        },
      ],
    };

    await expect(service.create('user-id', dto)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(sequelize.transaction).not.toHaveBeenCalled();
  });
});
