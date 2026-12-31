import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { MAX_PAGE_CONTENT_LENGTH } from '../documents-body-limit';

/** Names are stored NFC so searching and sorting do not depend on the uploading OS. */
export const NormalizeName = () =>
  Transform(({ value }) =>
    typeof value === 'string' ? value.normalize('NFC').trim() : value,
  );

/** Optional on PATCH, but never null. */
const Present = () => ValidateIf((_, value) => value !== undefined);

export class CreateFolderDto {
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
  parentId?: string | null;

  @ApiProperty({ example: 'Specs' })
  @NormalizeName()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({ example: '📁' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  icon?: string;
}

export class UpdateFolderDto {
  @ApiPropertyOptional()
  @Present()
  @NormalizeName()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @Present()
  @IsString()
  @IsNotEmpty()
  @MaxLength(16)
  icon?: string;

  @ApiPropertyOptional({ nullable: true, description: 'null moves to the root' })
  @IsOptional()
  @IsString()
  parentId?: string | null;
}

export class CreateDocumentDto {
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

  @ApiProperty({ example: 'Release checklist' })
  @NormalizeName()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({ example: '📄' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  icon?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  pinned?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(MAX_PAGE_CONTENT_LENGTH)
  content?: string;
}

export class UpdateDocumentDto {
  @ApiPropertyOptional()
  @Present()
  @NormalizeName()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @Present()
  @IsString()
  @IsNotEmpty()
  @MaxLength(16)
  icon?: string;

  @ApiPropertyOptional({ nullable: true, description: 'null moves to the root' })
  @IsOptional()
  @IsString()
  folderId?: string | null;

  @ApiPropertyOptional()
  @Present()
  @IsBoolean()
  pinned?: boolean;

  @ApiPropertyOptional()
  @Present()
  @IsString()
  @MaxLength(MAX_PAGE_CONTENT_LENGTH)
  content?: string;

  @ApiPropertyOptional({ description: 'Required together with content' })
  @Present()
  @IsInt()
  @Min(0)
  baseContentVersion?: number;

  @ApiPropertyOptional({
    description: 'Without it, content that leaves out a drawing of the page is refused',
  })
  @Present()
  @IsBoolean()
  allowDrawingRemoval?: boolean;
}
