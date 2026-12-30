import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsString, MaxLength, ValidateIf } from 'class-validator';

const MAX_URL_LENGTH = 2048;

const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/** Optional on PATCH, but never null. */
const Present = () => ValidateIf((_, value) => value !== undefined);

export class ListMonitorsQueryDto {
  @ApiProperty({ description: 'Workspace id or slug', example: 'acme' })
  @IsString()
  @IsNotEmpty()
  workspaceId: string;
}

export class CreateMonitorDto {
  @ApiProperty({ example: 'Production API' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @ApiProperty({ example: 'https://api.example.com/health' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_URL_LENGTH)
  url: string;
}

export class UpdateMonitorDto {
  @ApiPropertyOptional()
  @Present()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional()
  @Present()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_URL_LENGTH)
  url?: string;

  @ApiPropertyOptional({ description: 'false pauses the checks' })
  @Present()
  // The global pipe converts types implicitly, which turns 'false' into true.
  @Transform(({ obj, key }) => obj[key])
  @IsBoolean()
  enabled?: boolean;
}
