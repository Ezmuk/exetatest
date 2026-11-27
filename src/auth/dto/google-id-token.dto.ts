import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class GoogleIdTokenDto {
  @ApiProperty({
    description: 'Google OpenID Connect ID token from the mobile sign-in flow.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(8192)
  idToken: string;
}
