import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export const MAX_TARGET_VALUE = 1_000_000_000_000;

export const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/**
 * The global pipe converts types implicitly, which turns '' and null into 0 and
 * 'false' into true. Validating the value that was sent rejects them instead.
 */
export const AsSent = () => Transform(({ obj, key }) => obj[key]);

/** Optional on PATCH, but never null. */
const Present = () => ValidateIf((_, value) => value !== undefined);

export class CreateTargetDto {
  @ApiProperty({ example: 'acme' })
  @IsString()
  @IsNotEmpty()
  workspaceId: string;

  @ApiProperty({ example: 'January revenue' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  label: string;

  @ApiProperty({ example: 'VND' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(24)
  unit: string;

  @ApiProperty({ example: 100000000 })
  @AsSent()
  @IsInt()
  @Min(1)
  @Max(MAX_TARGET_VALUE)
  targetValue: number;

  @ApiPropertyOptional({ nullable: true, example: '2027-01-31' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '$property must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  dueDate?: string | null;
}

export class UpdateTargetDto {
  @ApiPropertyOptional()
  @Present()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  label?: string;

  @ApiPropertyOptional()
  @Present()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(24)
  unit?: string;

  @ApiPropertyOptional()
  @Present()
  @AsSent()
  @IsInt()
  @Min(1)
  @Max(MAX_TARGET_VALUE)
  targetValue?: number;

  @ApiPropertyOptional({ nullable: true, description: 'null removes the due date' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '$property must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  dueDate?: string | null;

  @ApiPropertyOptional()
  @Present()
  @AsSent()
  @IsBoolean()
  archived?: boolean;
}

export class TargetWorkspaceQueryDto {
  @ApiProperty({ example: 'acme' })
  @IsString()
  @IsNotEmpty()
  workspaceId: string;
}

export class ListTargetsQueryDto extends TargetWorkspaceQueryDto {
  @ApiPropertyOptional({ enum: ['true', 'false'], default: 'false' })
  @IsOptional()
  @IsIn(['true', 'false'])
  archived?: string;
}

export class CreateTargetEntryDto {
  @ApiProperty({ description: 'Chosen by the client; sending it again is harmless' })
  @IsUUID()
  id: string;

  @ApiProperty({ example: 5000000 })
  @AsSent()
  @IsInt()
  @Min(1)
  @Max(MAX_TARGET_VALUE)
  amount: number;

  @ApiProperty({ example: 'Acme contract' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(280)
  reason: string;

  @ApiProperty({ example: '2026-12-29T08:30:00.000Z' })
  @IsISO8601({ strict: true })
  @Matches(/T.+(Z|[+-]\d{2}:\d{2})$/, {
    message: '$property must include a time and a time zone',
  })
  occurredAt: string;
}
