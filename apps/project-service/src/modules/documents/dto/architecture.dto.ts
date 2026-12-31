import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { NormalizeName } from './document.dto';
import { MAX_PAGE_CONTENT_LENGTH } from '../documents-body-limit';

export class GetArchitectureDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  projectId: string;
}

export class CreateArchitectureDto extends GetArchitectureDto {
  @ApiProperty({ example: 'Architecture' })
  @NormalizeName()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(MAX_PAGE_CONTENT_LENGTH)
  content?: string;
}
