import { User } from '@app/common';
import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateTargetDto,
  CreateTargetEntryDto,
  ListTargetsQueryDto,
  UpdateTargetDto,
} from './dto/target.dto';
import { TargetEntriesService } from './target-entries.service';
import { TargetsService } from './targets.service';

@ApiTags('Targets')
@Controller('targets')
export class TargetsController {
  constructor(
    private readonly targetsService: TargetsService,
    private readonly entriesService: TargetEntriesService,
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
