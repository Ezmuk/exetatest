import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectConnection, InjectModel } from '@nestjs/sequelize';
import { createHash, randomBytes } from 'crypto';
import { Op, Sequelize, Transaction } from 'sequelize';
import { RefreshToken } from '../models/refresh-token.model';
import { User } from '../models/user.model';
import { JwtPayload } from './jwt.strategy';

export const ACCESS_TOKEN_TTL_SECONDS = 900;
export const REFRESH_TOKEN_TTL_DAYS = 30;

@Injectable()
export class AuthTokensService {
  constructor(
    private readonly jwtService: JwtService,
    @InjectConnection()
    private readonly sequelize: Sequelize,
    @InjectModel(RefreshToken)
    private readonly refreshTokenModel: typeof RefreshToken,
  ) {}

  private hashRefreshToken(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }

  private async createTokenPair(
    userId: string,
    transaction: Transaction,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const payload: JwtPayload = { userId };
    const accessToken = this.jwtService.sign(payload, {
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    });
    const refreshToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_TTL_DAYS);

    await this.refreshTokenModel.create(
      {
        userId,
        tokenHash: this.hashRefreshToken(refreshToken),
        expiresAt,
      },
      { transaction },
    );

    return { accessToken, refreshToken };
  }

  private formatTokens(tokens: { accessToken: string; refreshToken: string }) {
    return {
      tokens: {
        ...tokens,
        accessTokenExpiresIn: ACCESS_TOKEN_TTL_SECONDS,
      },
    };
  }

  async issueForUser(user: User, displayName?: string) {
    const tokens = await this.sequelize.transaction((transaction) =>
      this.createTokenPair(user.id, transaction),
    );
    return {
      user: {
        id: user.id,
        email: user.email,
        name: displayName ?? user.email.split('@')[0],
        avatar: user.avatar ?? null,
      },
      ...this.formatTokens(tokens),
    };
  }

  async refresh(refreshToken: string) {
    const tokenHash = this.hashRefreshToken(refreshToken);
    const tokens = await this.sequelize.transaction(async (transaction) => {
      const currentToken = await this.refreshTokenModel.findOne({
        where: {
          tokenHash,
          revokedAt: null,
          expiresAt: { [Op.gt]: new Date() },
        },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!currentToken) {
        throw new UnauthorizedException('Invalid or expired refresh token');
      }

      await currentToken.update({ revokedAt: new Date() }, { transaction });
      return this.createTokenPair(currentToken.userId, transaction);
    });

    return this.formatTokens(tokens);
  }

  async revoke(refreshToken: string): Promise<{ success: true }> {
    await this.refreshTokenModel.update(
      { revokedAt: new Date() },
      {
        where: {
          tokenHash: this.hashRefreshToken(refreshToken),
          revokedAt: null,
        },
      },
    );
    return { success: true };
  }
}
