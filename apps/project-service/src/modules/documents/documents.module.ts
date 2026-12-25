import { Module } from '@nestjs/common';
import { DocumentsAccess } from './documents-access';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { DriveFilesController } from './drive-files.controller';
import { DriveFilesService } from './drive-files.service';
import { FoldersController } from './folders.controller';
import { FoldersService } from './folders.service';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';
import { TrashController } from './trash.controller';
import { TrashService } from './trash.service';
import { WorkspacesModule } from '../workspaces/workspaces.module';

@Module({
  imports: [WorkspacesModule],
  // DocumentsController owns `documents/:id`, so it must stay last.
  controllers: [
    FoldersController,
    SearchController,
    TrashController,
    DriveFilesController,
    DocumentsController,
  ],
  providers: [
    DocumentsAccess,
    DocumentsService,
    DriveFilesService,
    FoldersService,
    SearchService,
    TrashService,
  ],
  exports: [DocumentsService],
})
export class DocumentsModule {}
