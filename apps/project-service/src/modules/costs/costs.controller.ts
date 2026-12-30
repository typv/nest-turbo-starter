import { User } from '@app/common';
import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CostFilesService } from './cost-files.service';
import { CostsService } from './costs.service';
import {
  BillsQueryDto,
  CreateBillFileDto,
  CreateBillsDto,
  UpdateBillDto,
} from './dto/cost.dto';

@ApiTags('Costs')
@Controller('costs')
export class CostsController {
  constructor(
    private readonly costsService: CostsService,
    private readonly filesService: CostFilesService,
  ) {}

  @ApiOperation({ summary: 'Get the bills recorded for a period' })
  @Get('bills')
  findBills(@Query() query: BillsQueryDto, @User('id') memberId: string) {
    return this.costsService.findBills(query, memberId);
  }

  @ApiOperation({ summary: 'Record one or more bills of a month' })
  @Post('bills')
  create(@Body() dto: CreateBillsDto, @User('id') memberId: string) {
    return this.costsService.create(dto, memberId);
  }

  @ApiOperation({ summary: 'Replace the details of a bill' })
  @Put('bills/:id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateBillDto,
    @User('id') memberId: string,
  ) {
    return this.costsService.update(id, dto, memberId);
  }

  @ApiOperation({ summary: 'Delete a bill and its files' })
  @Delete('bills/:id')
  remove(@Param('id') id: string, @User('id') memberId: string) {
    return this.costsService.remove(id, memberId);
  }

  @ApiOperation({ summary: 'Create a presigned upload for a file of a bill' })
  @Post('bills/:id/files')
  createUpload(
    @Param('id') id: string,
    @Body() dto: CreateBillFileDto,
    @User('id') memberId: string,
  ) {
    return this.filesService.createUpload(id, dto, memberId);
  }

  @ApiOperation({ summary: 'Verify and complete a presigned upload' })
  @Post('files/:id/complete')
  completeUpload(@Param('id') id: string, @User('id') memberId: string) {
    return this.filesService.completeUpload(id, memberId);
  }

  @ApiOperation({ summary: 'Create a signed download URL' })
  @Get('files/:id/download')
  getDownloadUrl(@Param('id') id: string, @User('id') memberId: string) {
    return this.filesService.getDownloadUrl(id, memberId);
  }

  @ApiOperation({ summary: 'Create a signed URL that displays the file' })
  @Get('files/:id/preview')
  getPreviewUrl(@Param('id') id: string, @User('id') memberId: string) {
    return this.filesService.getPreviewUrl(id, memberId);
  }

  @ApiOperation({ summary: 'Delete a file of a bill' })
  @Delete('files/:id')
  removeFile(@Param('id') id: string, @User('id') memberId: string) {
    return this.filesService.remove(id, memberId);
  }
}
