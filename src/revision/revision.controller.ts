import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateRevisionDto } from './dto/create-revision.dto';
import { RevisionService } from './revision.service';

@ApiTags('revisions')
@Controller('revisions')
export class RevisionController {
  constructor(private readonly revisionService: RevisionService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Create a revision from ordered multiple-choice questions',
    description:
      'Creates the revision and its questions/options in the current response-table format for live games.',
  })
  @ApiBody({ type: CreateRevisionDto })
  @ApiCreatedResponse({
    description: 'Revision created successfully',
    schema: { example: { id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' } },
  })
  @ApiUnauthorizedResponse({ description: 'Unauthorized' })
  create(
    @CurrentUser() user: { id: string },
    @Body() dto: CreateRevisionDto,
  ): Promise<{ id: string }> {
    return this.revisionService.create(user.id, dto);
  }
}
