import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { GoogleAuthPlatform } from '../auth.constants';

export class GoogleIdTokenDto {
  @ApiProperty({
    description: 'Google OpenID Connect ID token from the sign-in flow.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(8192)
  idToken: string;

  @ApiProperty({
    enum: GoogleAuthPlatform,
    description: 'Platform whose Google OAuth client issued the ID token.',
  })
  @IsEnum(GoogleAuthPlatform)
  platform: GoogleAuthPlatform;
}
