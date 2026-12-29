import { Module } from '@nestjs/common';
import { LarkAssignmentWorker } from './lark-assignment-worker';
import { LarkCommandListener } from './lark-command-listener';
import { AgentModule } from '../agent/agent.module';

@Module({
  imports: [AgentModule],
  providers: [LarkAssignmentWorker, LarkCommandListener],
  exports: [LarkAssignmentWorker, LarkCommandListener],
})
export class LarkModule {}
