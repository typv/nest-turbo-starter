import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const MAX_DRIVE_FILE_SIZE = 25 * 1024 * 1024;

export class CreateDriveUploadDto {
  @ApiProperty({ example: 'acme' })
  @IsString()
  @IsNotEmpty()
  workspaceId: string;

  @ApiPropertyOptional({ nullable: true, description: 'Private documents of a project' })
  @IsOptional()
  @IsString()
  projectId?: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Omit or null for the root' })
  @IsOptional()
  @IsString()
  folderId?: string | null;

  @ApiProperty({ example: 'Đặc tả.pdf' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1024)
  fileName: string;

  @ApiProperty({ example: 'application/pdf' })
  @IsString()
  @MaxLength(255)
  @Matches(/^[\w.+-]+\/[\w.+-]+$/, { message: 'contentType must be a MIME type' })
  contentType: string;

  @ApiProperty({ example: 102400 })
  @IsInt()
  @Min(1)
  @Max(MAX_DRIVE_FILE_SIZE)
  fileSize: number;
}
