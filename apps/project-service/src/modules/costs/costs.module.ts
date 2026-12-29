import { Module } from '@nestjs/common';
import { CostsAccess } from './costs-access';
import { CostsController } from './costs.controller';
import { CostsService } from './costs.service';
import { WorkspacesModule } from '../workspaces/workspaces.module';

@Module({
  imports: [WorkspacesModule],
  controllers: [CostsController],
  providers: [CostsAccess, CostsService],
})
export class CostsModule {}
