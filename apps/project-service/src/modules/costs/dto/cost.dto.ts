import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsISO8601,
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
  ValidateNested,
} from 'class-validator';
import type { CostCurrency } from '../../../data-access';
import { MAX_DRIVE_FILE_SIZE } from '../../documents/dto/drive-file.dto';
import type { RateScope } from '../exchange-rates';

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const IsMonth = () => Matches(MONTH_PATTERN, { message: '$property must be YYYY-MM' });

const Trim = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

/** A real day, so 30 February is refused. */
const IsDay = () => (target: object, key: string) => {
  Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '$property must be YYYY-MM-DD' })(
    target,
    key,
  );
  IsISO8601({ strict: true })(target, key);
};

/**
 * The global pipe converts types implicitly, which turns '' and null into 0.
 * Validating the value that was sent keeps an empty amount from being saved.
 */
const AsSent = () => Transform(({ obj, key }) => obj[key]);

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

/** Null is a choice of its own (shared), so a missing project is refused. */
const IsProjectOrShared = () => ValidateIf((_, value) => value !== null);

export class BillLineDto extends CostAmountDto {
  @ApiProperty({ example: 'VPS' })
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({ nullable: true, example: 'Invoice 1024' })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export class CreateBillsDto {
  @ApiProperty({ example: 'acme' })
  @IsString()
  @IsNotEmpty()
  workspaceId: string;

  @ApiProperty({ nullable: true, description: 'null for bills shared by the workspace' })
  @IsProjectOrShared()
  @IsString()
  @IsNotEmpty()
  projectId: string | null;

  @ApiProperty({ example: '2026-12' })
  @IsMonth()
  month: string;

  @ApiPropertyOptional({
    nullable: true,
    example: '2026-12-25',
    description: 'The day the bills were paid, in the same month',
  })
  @IsOptional()
  @IsDay()
  paymentDate?: string | null;

  @ApiProperty({ type: [BillLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => BillLineDto)
  bills: BillLineDto[];
}

export class UpdateBillDto extends BillLineDto {
  @ApiProperty({ nullable: true, description: 'null for a bill shared by the workspace' })
  @IsProjectOrShared()
  @IsString()
  @IsNotEmpty()
  projectId: string | null;

  @ApiProperty({ example: '2026-12' })
  @IsMonth()
  month: string;

  @ApiPropertyOptional({
    nullable: true,
    example: '2026-12-25',
    description: 'In the same month. Omit to keep the date, unless the month changes',
  })
  @IsOptional()
  @IsDay()
  paymentDate?: string | null;
}

export class CreateBillFileDto {
  @ApiProperty({ example: 'Hoá đơn 12.pdf' })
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

export class BillsQueryDto {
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
