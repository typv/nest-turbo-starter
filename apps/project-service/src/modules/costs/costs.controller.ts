import { User } from '@app/common';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CostsService } from './costs.service';
import {
  CostReportQueryDto,
  CreateCostDto,
  SetCostPriceDto,
  UpdateCostDto,
} from './dto/cost.dto';

@ApiTags('Costs')
@Controller('costs')
export class CostsController {
  constructor(private readonly costsService: CostsService) {}

  @ApiOperation({ summary: 'Get costs with their VND amount per month' })
  @Get('report')
  report(@Query() query: CostReportQueryDto, @User('id') memberId: string) {
    return this.costsService.report(query, memberId);
  }

  @ApiOperation({ summary: 'Create a monthly or one-time cost' })
  @Post()
  create(@Body() dto: CreateCostDto, @User('id') memberId: string) {
    return this.costsService.create(dto, memberId);
  }

  @ApiOperation({ summary: 'Rename, move or end a cost' })
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateCostDto,
    @User('id') memberId: string,
  ) {
    return this.costsService.update(id, dto, memberId);
  }

  @ApiOperation({ summary: 'Set the price from a month, or for that month only' })
  @Put(':id/prices/:month')
  setPrice(
    @Param('id') id: string,
    @Param('month') month: string,
    @Body() dto: SetCostPriceDto,
    @User('id') memberId: string,
  ) {
    return this.costsService.setPrice(id, month, dto, memberId);
  }

  @ApiOperation({ summary: 'Remove one price change' })
  @Delete(':id/prices/:month')
  removePrice(
    @Param('id') id: string,
    @Param('month') month: string,
    @User('id') memberId: string,
  ) {
    return this.costsService.removePrice(id, month, memberId);
  }

  @ApiOperation({ summary: 'Delete a cost from every month' })
  @Delete(':id')
  remove(@Param('id') id: string, @User('id') memberId: string) {
    return this.costsService.remove(id, memberId);
  }
}
