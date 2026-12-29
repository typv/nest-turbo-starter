import { User } from '@app/common';
import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SearchService } from './search.service';

@ApiTags('Documents')
@Controller('documents/search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @ApiOperation({ summary: 'Search folders and documents by name' })
  @ApiQuery({ name: 'workspaceId', required: false })
  @ApiQuery({ name: 'projectId', required: false })
  @Get()
  search(
    @User('id') memberId: string,
    @Query('workspaceId') workspaceId?: string,
    @Query('q') query?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.searchService.search(memberId, workspaceId, query, projectId);
  }
}
