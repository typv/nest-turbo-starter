import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
} from 'class-validator';

export class CreateProjectDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  id?: string;

  @ApiProperty({ example: 'LNDev UI - Core Components' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: 'CORE' })
  @IsString()
  @IsNotEmpty()
  teamId: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Teams sharing this project; teamId is kept as the primary team',
  })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @IsOptional()
  teamIds?: string[];

  @ApiPropertyOptional({ example: 'mason' })
  @IsString()
  @IsOptional()
  leadId?: string;

  @ApiPropertyOptional({ default: 'in-progress' })
  @IsString()
  @IsOptional()
  statusId?: string;

  @ApiPropertyOptional({ default: 'started' })
  @IsString()
  @IsOptional()
  statusCategory?: string;

  @ApiPropertyOptional({ default: 'no-priority' })
  @IsString()
  @IsOptional()
  priorityId?: string;

  @ApiPropertyOptional({ default: 'on-track' })
  @IsString()
  @IsOptional()
  healthId?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsNumber()
  @IsOptional()
  percentComplete?: number;

  @ApiPropertyOptional({ default: 'Cuboid' })
  @IsString()
  @IsOptional()
  icon?: string;

  @ApiPropertyOptional({ example: '2025-03-08' })
  @IsString()
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional({ example: '2025-06-30' })
  @IsString()
  @IsOptional()
  targetDate?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  initiativeId?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @IsOptional()
  labelIds?: string[];

  @ApiPropertyOptional({
    type: [String],
    description: 'Workspace members assigned to the project',
  })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @IsOptional()
  memberIds?: string[];

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  summary?: string;

  @ApiPropertyOptional()
  @IsArray()
  @IsOptional()
  @Type(() => Object)
  description?: any[];

  @ApiPropertyOptional()
  @IsArray()
  @IsOptional()
  @Type(() => Object)
  resources?: any[];
}

export class UpdateProjectDto {
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  teamId?: string;

  @ApiPropertyOptional({
    type: [String],
    description:
      'Replace the teams sharing this project; teamId remains the primary team',
  })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @IsOptional()
  teamIds?: string[];

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  leadId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  statusId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  statusCategory?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  priorityId?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  healthId?: string;

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  percentComplete?: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  icon?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  startDate?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  targetDate?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  initiativeId?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @IsOptional()
  labelIds?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Replace the project member set' })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @IsOptional()
  memberIds?: string[];

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  summary?: string;

  @ApiPropertyOptional()
  @IsArray()
  @IsOptional()
  @Type(() => Object)
  description?: any[];

  @ApiPropertyOptional()
  @IsArray()
  @IsOptional()
  @Type(() => Object)
  resources?: any[];
}

export class CreateProjectUpdateDto {
  @ApiProperty({ enum: ['on-track', 'at-risk', 'off-track'], default: 'on-track' })
  @IsEnum(['on-track', 'at-risk', 'off-track'])
  health: 'on-track' | 'at-risk' | 'off-track';

  @ApiProperty({
    type: Array,
    example: [{ type: 'paragraph', text: 'Sprint on schedule.' }],
  })
  @IsArray()
  @Type(() => Object)
  blocks: any[];
}

export class UpdateProjectUpdateDto {
  @ApiPropertyOptional({ enum: ['on-track', 'at-risk', 'off-track'] })
  @IsEnum(['on-track', 'at-risk', 'off-track'])
  @IsOptional()
  health?: 'on-track' | 'at-risk' | 'off-track';

  @ApiPropertyOptional({ type: Array })
  @IsArray()
  @IsOptional()
  @Type(() => Object)
  blocks?: any[];
}

export class ReplaceProjectMembersDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  memberIds: string[];
}

export class CreateMilestoneDto {
  @ApiProperty({ example: 'Alpha Release' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: '2025-04-15', nullable: true })
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/u)
  @IsOptional()
  targetDate?: string | null;

  @ApiPropertyOptional({ example: 'Complete the first release candidate.' })
  @IsString()
  @IsOptional()
  description?: string | null;
}

export class UpdateMilestoneDto {
  @ApiPropertyOptional({ example: 'Beta Release' })
  @IsString()
  @IsNotEmpty()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: '2025-05-15', nullable: true })
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/u)
  @IsOptional()
  targetDate?: string | null;

  @ApiPropertyOptional({
    example: 'Complete the second release candidate.',
    nullable: true,
  })
  @IsString()
  @IsOptional()
  description?: string | null;
}

export class ReorderMilestonesDto {
  @ApiProperty({ type: [String], description: 'All milestone IDs in the desired order' })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  milestoneIds: string[];
}

export class CreateProjectDependencyDto {
  @ApiProperty({ enum: ['blocked-by', 'blocking'] })
  @IsIn(['blocked-by', 'blocking'])
  relation: 'blocked-by' | 'blocking';

  @ApiProperty({ description: 'The other project in the dependency relationship' })
  @IsString()
  @IsNotEmpty()
  projectId: string;
}
