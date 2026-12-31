import { User } from '@app/common';
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ArchitectureService } from './architecture.service';
import { CreateArchitectureDto, GetArchitectureDto } from './dto/architecture.dto';

@ApiTags('Documents')
@Controller('documents/architecture')
export class ArchitectureController {
  constructor(private readonly architectureService: ArchitectureService) {}

  @ApiOperation({ summary: 'Find the architecture page of a project' })
  @Get()
  find(@Query() query: GetArchitectureDto, @User('id') memberId: string) {
    return this.architectureService.find(memberId, query.projectId);
  }

  @ApiOperation({ summary: 'Create the architecture page of a project, or return it' })
  @Post()
  create(@Body() dto: CreateArchitectureDto, @User('id') memberId: string) {
    return this.architectureService.create(memberId, dto);
  }
}
