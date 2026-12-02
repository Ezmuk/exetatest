import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateRevisionQuestionDto {
  @ApiProperty({ example: 'What is the capital of North Kivu?' })
  @IsString()
  @IsNotEmpty()
  question: string;

  @ApiProperty({ example: ['Goma', 'Bukavu', 'Beni'], type: [String] })
  @IsArray()
  @ArrayMinSize(2)
  @IsString({ each: true })
  options: string[];

  @ApiProperty({ example: 0, minimum: 0 })
  @IsInt()
  @Min(0)
  correct_option_index: number;

  @ApiProperty({ example: 30, minimum: 1, maximum: 2147483 })
  @IsInt()
  @Min(1)
  @Max(2147483)
  time_limit_seconds: number;
}

export class CreateRevisionDto {
  @ApiProperty({ example: 'Révision de géographie', maxLength: 255 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @ApiProperty({ type: [CreateRevisionQuestionDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateRevisionQuestionDto)
  questions: CreateRevisionQuestionDto[];
}
