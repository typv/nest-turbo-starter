import { User } from '@app/common';
import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DriveFilesService } from './drive-files.service';
import { CreateDriveUploadDto } from './dto/drive-file.dto';

@ApiTags('Documents')
@Controller('documents')
export class DriveFilesController {
  constructor(private readonly driveFilesService: DriveFilesService) {}

  @ApiOperation({ summary: 'Create a presigned upload for a drive file' })
  @Post('files/presign')
  createUpload(@Body() dto: CreateDriveUploadDto, @User('id') memberId: string) {
    return this.driveFilesService.createUpload(dto, memberId);
  }

  @ApiOperation({ summary: 'Verify and publish an uploaded file' })
  @Post(':id/complete')
  completeUpload(@Param('id') id: string, @User('id') memberId: string) {
    return this.driveFilesService.completeUpload(id, memberId);
  }

  @ApiOperation({ summary: 'Signed download URL' })
  @Get(':id/download')
  getDownloadUrl(@Param('id') id: string, @User('id') memberId: string) {
    return this.driveFilesService.getDownloadUrl(id, memberId);
  }

  @ApiOperation({ summary: 'Signed inline URL for images and PDFs' })
  @Get(':id/preview')
  getPreviewUrl(@Param('id') id: string, @User('id') memberId: string) {
    return this.driveFilesService.getPreviewUrl(id, memberId);
  }
}
