import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import type { CostBilling, CostCurrency, CostKind } from '../../../data-access';
import type { PriceScope } from '../cost-timeline';
import type { RateScope } from '../exchange-rates';

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const IsMonth = () => Matches(MONTH_PATTERN, { message: '$property must be YYYY-MM' });

const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/**
 * The global pipe converts types implicitly, which turns '' and null into 0.
 * Validating the value that was sent keeps an empty amount from being saved.
 */
const AsSent = () => Transform(({ obj, key }) => obj[key]);

/** A day of the month, or null when only the month is known. */
const IsOptionalDay = () =>
  applyDecorators(AsSent(), IsOptional(), IsInt(), Min(1), Max(31));

/** Optional on PATCH, but never null. */
const Present = () => ValidateIf((_, value) => value !== undefined);

export class CostAmountDto {
  @ApiProperty({ example: 200000 })
  @AsSent()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount: number;

  @ApiProperty({ enum: ['VND', 'USD'] })
  @IsIn(['VND', 'USD'])
  currency: CostCurrency;

  @ApiPropertyOptional({
    nullable: true,
    description: 'VND for one USD; required for USD, null follows the workspace rates',
  })
  @ValidateIf((dto: CostAmountDto) => dto.currency === 'USD' && dto.exchangeRate !== null)
  @AsSent()
  @IsNumber({ maxDecimalPlaces: 4 })
  @IsPositive()
  exchangeRate?: number | null;
}

export class CreateCostDto extends CostAmountDto {
  @ApiProperty({ example: 'acme' })
  @IsString()
  @IsNotEmpty()
  workspaceId: string;

  @ApiPropertyOptional({ nullable: true, description: 'Omit or null for a shared cost' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  projectId?: string | null;

  @ApiProperty({ example: 'VPS' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiProperty({ enum: ['monthly', 'one_time'] })
  @IsIn(['monthly', 'one_time'])
  kind: CostKind;

  @ApiProperty({ example: '2026-12', description: 'First month, or the only month' })
  @IsMonth()
  month: string;

  @ApiPropertyOptional({
    nullable: true,
    example: 15,
    description: 'First day, on which a prepaid cost is paid every month',
  })
  @IsOptionalDay()
  startDay?: number | null;

  @ApiPropertyOptional({ enum: ['prepaid', 'on_demand'], default: 'prepaid' })
  @Present()
  @IsIn(['prepaid', 'on_demand'])
  billing?: CostBilling;

  @ApiPropertyOptional({ nullable: true, example: '2027-06' })
  @IsOptional()
  @IsMonth()
  endMonth?: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Last day in use within endMonth' })
  @IsOptionalDay()
  endDay?: number | null;
}

export class UpdateCostDto {
  @ApiPropertyOptional()
  @Present()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ nullable: true, description: 'null makes it a shared cost' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  projectId?: string | null;

  @ApiPropertyOptional({ example: '2026-12', description: 'Moves the first month' })
  @Present()
  @IsMonth()
  month?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptionalDay()
  startDay?: number | null;

  @ApiPropertyOptional({ enum: ['prepaid', 'on_demand'] })
  @Present()
  @IsIn(['prepaid', 'on_demand'])
  billing?: CostBilling;

  @ApiPropertyOptional({ nullable: true, description: 'null keeps the cost running' })
  @IsOptional()
  @IsMonth()
  endMonth?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Last day in use within endMonth; read only together with endMonth',
  })
  @IsOptionalDay()
  endDay?: number | null;
}

export class SetCostPriceDto extends CostAmountDto {
  @ApiProperty({ enum: ['month', 'onward'] })
  @IsIn(['month', 'onward'])
  scope: PriceScope;
}

export class RateWorkspaceDto {
  @ApiProperty({ example: 'acme' })
  @IsString()
  @IsNotEmpty()
  workspaceId: string;
}

export class SetExchangeRateDto extends RateWorkspaceDto {
  @ApiProperty({ example: 26000, description: 'VND for one USD' })
  @AsSent()
  @IsNumber({ maxDecimalPlaces: 4 })
  @IsPositive()
  @Max(1_000_000)
  rate: number;

  @ApiProperty({ enum: ['month', 'onward'] })
  @IsIn(['month', 'onward'])
  scope: RateScope;
}

export class CostReportQueryDto {
  @ApiProperty({ example: 'acme' })
  @IsString()
  @IsNotEmpty()
  workspaceId: string;

  @ApiProperty({ example: '2026-07' })
  @IsMonth()
  from: string;

  @ApiProperty({ example: '2026-12' })
  @IsMonth()
  to: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  projectId?: string;
}
