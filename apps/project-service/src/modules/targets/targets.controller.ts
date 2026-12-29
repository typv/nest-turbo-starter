import { User } from '@app/common';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateTargetDto,
  CreateTargetEntryDto,
  ListTargetsQueryDto,
  SaveTargetRemindersDto,
  TargetWorkspaceQueryDto,
  UpdateTargetDto,
} from './dto/target.dto';
import { TargetEntriesService } from './target-entries.service';
import { TargetReminderSettingsService } from './target-reminder-settings.service';
import { TargetsService } from './targets.service';

@ApiTags('Targets')
@Controller('targets')
export class TargetsController {
  constructor(
    private readonly targetsService: TargetsService,
    private readonly entriesService: TargetEntriesService,
    private readonly reminderSettings: TargetReminderSettingsService,
  ) {}

  @ApiOperation({ summary: 'List running or archived targets with their progress' })
  @Get()
  list(@Query() query: ListTargetsQueryDto, @User('id') memberId: string) {
    return this.targetsService.list(query, memberId);
  }

  @ApiOperation({ summary: 'Create a target' })
  @Post()
  create(@Body() dto: CreateTargetDto, @User('id') memberId: string) {
    return this.targetsService.create(dto, memberId);
  }

  @ApiOperation({ summary: 'Get when Telegram groups are reminded of running targets' })
  @Get('reminder-settings')
  getReminderSettings(
    @Query() query: TargetWorkspaceQueryDto,
    @User('id') memberId: string,
  ) {
    return this.reminderSettings.get(query.workspaceId, memberId);
  }

  @ApiOperation({ summary: 'Set when Telegram groups are reminded of running targets' })
  @Put('reminder-settings')
  saveReminderSettings(
    @Query() query: TargetWorkspaceQueryDto,
    @Body() dto: SaveTargetRemindersDto,
    @User('id') memberId: string,
  ) {
    return this.reminderSettings.save(query.workspaceId, dto, memberId);
  }

  @ApiOperation({ summary: 'Change, archive or restore a target' })
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTargetDto,
    @User('id') memberId: string,
  ) {
    return this.targetsService.update(id, dto, memberId);
  }

  @ApiOperation({ summary: 'Get the latest entries of a target' })
  @Get(':id/entries')
  listEntries(@Param('id') id: string, @User('id') memberId: string) {
    return this.entriesService.list(id, memberId);
  }

  @ApiOperation({ summary: 'Record progress towards a target' })
  @Post(':id/entries')
  record(
    @Param('id') id: string,
    @Body() dto: CreateTargetEntryDto,
    @User('id') memberId: string,
  ) {
    return this.entriesService.record(id, dto, memberId);
  }

  @ApiOperation({ summary: 'Delete an entry recorded by mistake' })
  @Delete(':id/entries/:entryId')
  removeEntry(
    @Param('id') id: string,
    @Param('entryId') entryId: string,
    @User('id') memberId: string,
  ) {
    return this.entriesService.remove(id, entryId, memberId);
  }
}
