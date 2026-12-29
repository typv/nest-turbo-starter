import { User } from '@app/common';
import { Body, Controller, Delete, Param, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RateWorkspaceDto, SetExchangeRateDto } from './dto/cost.dto';
import { ExchangeRatesService } from './exchange-rates.service';

@ApiTags('Costs')
@Controller('costs/rates')
export class ExchangeRatesController {
  constructor(private readonly exchangeRatesService: ExchangeRatesService) {}

  @ApiOperation({ summary: 'Set the USD rate from a month, or for that month only' })
  @Put(':month')
  setRate(
    @Param('month') month: string,
    @Body() dto: SetExchangeRateDto,
    @User('id') memberId: string,
  ) {
    return this.exchangeRatesService.setRate(month, dto, memberId);
  }

  @ApiOperation({ summary: 'Remove one rate change' })
  @Delete(':month')
  removeRate(
    @Param('month') month: string,
    @Query() query: RateWorkspaceDto,
    @User('id') memberId: string,
  ) {
    return this.exchangeRatesService.removeRate(month, query.workspaceId, memberId);
  }
}
