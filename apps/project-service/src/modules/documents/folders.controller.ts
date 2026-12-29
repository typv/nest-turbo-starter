import { User } from '@app/common';
import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CreateFolderDto, UpdateFolderDto } from './dto/document.dto';
import { FoldersService } from './folders.service';

@ApiTags('Documents')
@Controller('documents/folders')
export class FoldersController {
  constructor(private readonly foldersService: FoldersService) {}

  @ApiOperation({ summary: 'List every live folder of a workspace or project' })
  @ApiQuery({ name: 'workspaceId', required: false })
  @ApiQuery({ name: 'projectId', required: false })
  @Get()
  list(
    @User('id') memberId: string,
    @Query('workspaceId') workspaceId?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.foldersService.list(memberId, workspaceId, projectId);
  }

  @ApiOperation({ summary: 'Create a folder' })
  @Post()
  create(@Body() dto: CreateFolderDto, @User('id') memberId: string) {
    return this.foldersService.create(dto, memberId);
  }

  @ApiOperation({ summary: 'Rename or move a folder' })
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateFolderDto,
    @User('id') memberId: string,
  ) {
    return this.foldersService.update(id, dto, memberId);
  }

  @ApiOperation({ summary: 'Move a folder to the trash' })
  @Delete(':id')
  trash(@Param('id') id: string, @User('id') memberId: string) {
    return this.foldersService.trash(id, memberId);
  }
}
