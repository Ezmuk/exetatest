import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { getConnectionToken, getModelToken } from '@nestjs/sequelize';
import { RefreshToken } from '../models/refresh-token.model';
import { User } from '../models/user.model';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  AuthTokensService,
  REFRESH_TOKEN_TTL_DAYS,
} from './auth-tokens.service';

describe('AuthTokensService', () => {
  let service: AuthTokensService;
  const transaction = { LOCK: { UPDATE: 'UPDATE' } };
  let createdToken: { tokenHash: string; expiresAt: Date } | undefined;
  let revokedTokenHash: string | undefined;
  let rotatedAt: Date | undefined;
  interface RefreshTokenRow {
    userId: string;
    update: jest.Mock<
      Promise<void>,
      [{ revokedAt: Date }, { transaction: typeof transaction }]
    >;
  }
  const sequelize = {
    transaction: jest.fn(
      async (callback: (value: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    ),
  };
  const refreshTokenModel = {
    create: jest.fn(async (values: { tokenHash: string; expiresAt: Date }) => {
      createdToken = values;
      return {};
    }),
    findOne: jest.fn<Promise<RefreshTokenRow | null>, [object]>(),
    update: jest.fn(
      async (
        values: { revokedAt: Date },
        options: { where: { tokenHash: string } },
      ) => {
        revokedTokenHash = options.where.tokenHash;
        return [1];
      },
    ),
  };
  const jwtService = { sign: jest.fn() };
  const user = {
    id: 'user-id',
    email: 'student@example.com',
    avatar: 'https://cdn.example.com/avatar.png',
  } as User;

  beforeEach(async () => {
    jest.clearAllMocks();
    createdToken = undefined;
    revokedTokenHash = undefined;
    rotatedAt = undefined;
    jwtService.sign.mockReturnValue('app-access-token');

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthTokensService,
        { provide: JwtService, useValue: jwtService },
        { provide: getConnectionToken(), useValue: sequelize },
        {
          provide: getModelToken(RefreshToken),
          useValue: refreshTokenModel,
        },
      ],
    }).compile();

    service = module.get(AuthTokensService);
  });

  it('issues a short-lived access token and stores only a hashed refresh token', async () => {
    const result = await service.issueForUser(user, 'Student Name');
    const storedToken = createdToken;
    if (!storedToken) {
      throw new Error('Refresh token was not stored');
    }

    expect(result).toMatchObject({
      user: {
        id: user.id,
        email: user.email,
        name: 'Student Name',
        avatar: user.avatar,
      },
      tokens: {
        accessToken: 'app-access-token',
        accessTokenExpiresIn: ACCESS_TOKEN_TTL_SECONDS,
      },
    });
    expect(result.tokens.refreshToken).not.toBe(storedToken.tokenHash);
    expect(storedToken.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(storedToken.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(storedToken.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    );
    expect(jwtService.sign).toHaveBeenCalledWith(
      { userId: user.id },
      { expiresIn: ACCESS_TOKEN_TTL_SECONDS },
    );
  });

  it('rotates a refresh token and rejects an invalid or revoked token', async () => {
    const currentToken: RefreshTokenRow = {
      userId: user.id,
      update: jest.fn(async (values) => {
        rotatedAt = values.revokedAt;
      }),
    };
    refreshTokenModel.findOne.mockResolvedValue(currentToken);

    const result = await service.refresh('old-refresh-token');

    expect(rotatedAt).toBeInstanceOf(Date);
    expect(result.tokens.accessToken).toBe('app-access-token');
    expect(result.tokens.refreshToken).not.toBe('old-refresh-token');

    refreshTokenModel.findOne.mockResolvedValue(null);
    await expect(service.refresh('old-refresh-token')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('revokes a refresh token without storing its plaintext value', async () => {
    await expect(service.revoke('refresh-token-to-revoke')).resolves.toEqual({
      success: true,
    });

    expect(revokedTokenHash).not.toBe('refresh-token-to-revoke');
    expect(revokedTokenHash).toMatch(/^[a-f0-9]{64}$/);
  });
});
