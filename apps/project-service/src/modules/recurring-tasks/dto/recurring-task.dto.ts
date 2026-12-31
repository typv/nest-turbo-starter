import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmpty,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import type { RecurringFrequency } from '../../../data-access';
import { AsSent, Trim } from '../../targets/dto/target.dto';

/** Optional on PATCH, but never null. */
const Present = () => ValidateIf((_, value) => value !== undefined);

class RecurringTaskDetailsDto {
  @ApiPropertyOptional({ nullable: true, example: 'Pay with the company card' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Yearly tasks only' })
  @IsOptional()
  @AsSent()
  @IsInt()
  @Min(1)
  @Max(12)
  dueMonth?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    example: 25,
    description: 'Monthly and yearly tasks; a shorter month uses its last day',
  })
  @IsOptional()
  @AsSent()
  @IsInt()
  @Min(1)
  @Max(31)
  dueDay?: number | null;
}

export class CreateRecurringTaskDto extends RecurringTaskDetailsDto {
  @ApiProperty({ example: 'acme' })
  @IsString()
  @IsNotEmpty()
  workspaceId: string;

  @ApiProperty({ example: 'Pay for the VPS' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @ApiProperty({ enum: ['daily', 'monthly', 'yearly'] })
  @IsIn(['daily', 'monthly', 'yearly'])
  frequency: RecurringFrequency;
}

export class UpdateRecurringTaskDto extends RecurringTaskDetailsDto {
  @ApiPropertyOptional()
  @Present()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  /** Completed periods are written in the format of the frequency. */
  @IsEmpty({ message: 'frequency cannot be changed' })
  frequency?: string;
}

export class RecurringHistoryQueryDto {
  @ApiPropertyOptional({ description: 'Only periods before this one' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  before?: string;
}
