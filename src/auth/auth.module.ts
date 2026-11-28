import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { SequelizeModule } from '@nestjs/sequelize';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { User } from '../models/user.model';
import { Otp } from '../models/otp.model';
import { RefreshToken } from '../models/refresh-token.model';
import { AuthService } from './auth.service';
import { AuthTokensService } from './auth-tokens.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './jwt.strategy';
import { EmailModule } from '../email/email.module';
import { OtpCleanupService } from './otp-cleanup.service';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [
    ConfigModule,
    SequelizeModule.forFeature([User, Otp, RefreshToken]),
    PassportModule,
    EmailModule,
    UsersModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: '30d' },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthTokensService, JwtStrategy, OtpCleanupService],
  exports: [AuthService, JwtModule],
})
export class AuthModule {}
