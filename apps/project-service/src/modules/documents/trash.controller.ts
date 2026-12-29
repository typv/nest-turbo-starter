import { User } from '@app/common';
import { Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { TrashService } from './trash.service';

@ApiTags('Documents')
@Controller('documents')
export class TrashController {
  constructor(private readonly trashService: TrashService) {}

  @ApiOperation({ summary: 'List the trash of a workspace or project' })
  @ApiQuery({ name: 'workspaceId', required: false })
  @ApiQuery({ name: 'projectId', required: false })
  @Get('trash')
  list(
    @User('id') memberId: string,
    @Query('workspaceId') workspaceId?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.trashService.list(memberId, workspaceId, projectId);
  }

  @ApiOperation({ summary: 'Restore a folder' })
  @Post('folders/:id/restore')
  restoreFolder(@Param('id') id: string, @User('id') memberId: string) {
    return this.trashService.restoreFolder(id, memberId);
  }

  @ApiOperation({ summary: 'Restore a document' })
  @Post(':id/restore')
  restoreDocument(@Param('id') id: string, @User('id') memberId: string) {
    return this.trashService.restoreDocument(id, memberId);
  }

  @ApiOperation({ summary: 'Delete a trashed folder and everything in it' })
  @Delete('folders/:id/permanent')
  purgeFolder(@Param('id') id: string, @User('id') memberId: string) {
    return this.trashService.purgeFolder(id, memberId);
  }

  @ApiOperation({ summary: 'Delete a trashed document permanently' })
  @Delete(':id/permanent')
  purgeDocument(@Param('id') id: string, @User('id') memberId: string) {
    return this.trashService.purgeDocument(id, memberId);
  }
}
