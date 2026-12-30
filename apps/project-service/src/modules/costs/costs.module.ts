import { Module } from '@nestjs/common';
import { CostFilesService } from './cost-files.service';
import { CostsAccess } from './costs-access';
import { CostsController } from './costs.controller';
import { CostsService } from './costs.service';
import { ExchangeRatesController } from './exchange-rates.controller';
import { ExchangeRatesService } from './exchange-rates.service';
import { WorkspacesModule } from '../workspaces/workspaces.module';

@Module({
  imports: [WorkspacesModule],
  controllers: [CostsController, ExchangeRatesController],
  providers: [CostFilesService, CostsAccess, CostsService, ExchangeRatesService],
})
export class CostsModule {}
