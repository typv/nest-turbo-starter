import { User } from '@app/common';
import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { DocumentsService } from './documents.service';
import { CreateDocumentDto, UpdateDocumentDto } from './dto/document.dto';

/** Holds the `:id` routes, so the module registers it after the static ones. */
@ApiTags('Documents')
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @ApiOperation({ summary: 'List one folder of the workspace or of a project' })
  @ApiQuery({ name: 'workspaceId', required: false })
  @ApiQuery({ name: 'projectId', required: false })
  @ApiQuery({ name: 'folderId', required: false })
  @Get('browse')
  browse(
    @User('id') memberId: string,
    @Query('workspaceId') workspaceId?: string,
    @Query('folderId') folderId?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.documentsService.browse(memberId, workspaceId, folderId, projectId);
  }

  @ApiOperation({ summary: 'List the projects whose documents the member can open' })
  @ApiQuery({ name: 'workspaceId', required: false })
  @Get('projects')
  listOpenProjects(
    @User('id') memberId: string,
    @Query('workspaceId') workspaceId?: string,
  ) {
    return this.documentsService.listOpenProjects(memberId, workspaceId);
  }

  @ApiOperation({ summary: 'Get document by ID' })
  @Get(':id')
  findOne(@Param('id') id: string, @User('id') memberId: string) {
    return this.documentsService.findOne(id, memberId);
  }

  @ApiOperation({ summary: 'Create a page' })
  @Post()
  createDocument(@Body() dto: CreateDocumentDto, @User('id') creatorId: string) {
    return this.documentsService.createDocument(dto, creatorId);
  }

  @ApiOperation({ summary: 'Rename, move, pin or edit a document' })
  @Patch(':id')
  updateDocument(
    @Param('id') id: string,
    @Body() dto: UpdateDocumentDto,
    @User('id') memberId: string,
  ) {
    return this.documentsService.updateDocument(id, dto, memberId);
  }

  @ApiOperation({ summary: 'Move a document to the trash' })
  @Delete(':id')
  deleteDocument(@Param('id') id: string, @User('id') memberId: string) {
    return this.documentsService.deleteDocument(id, memberId);
  }
}
