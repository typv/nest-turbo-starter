import { Module } from '@nestjs/common';
import { LarkAssignmentWorker } from './lark-assignment-worker';
import { LarkCommandListener } from './lark-command-listener';
import { LarkDeliveryWorker } from './lark-delivery-worker';
import { AgentModule } from '../agent/agent.module';

@Module({
  imports: [AgentModule],
  providers: [LarkAssignmentWorker, LarkDeliveryWorker, LarkCommandListener],
  exports: [LarkAssignmentWorker, LarkDeliveryWorker, LarkCommandListener],
})
export class LarkModule {}
