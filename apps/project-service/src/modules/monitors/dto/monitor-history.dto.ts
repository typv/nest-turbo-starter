import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { UPTIME_WINDOWS, type UptimeWindow } from '../uptime';

export class MonitorHistoryQueryDto {
  @ApiProperty({ enum: UPTIME_WINDOWS })
  @IsIn(UPTIME_WINDOWS)
  window: UptimeWindow;
}

export class MonitorFailuresQueryDto extends MonitorHistoryQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page?: number;
}
