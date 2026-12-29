import { Module } from '@nestjs/common';
import { LarkAssignmentWorker } from './lark-assignment-worker';
import { LarkCommandListener } from './lark-command-listener';

@Module({
  providers: [LarkAssignmentWorker, LarkCommandListener],
  exports: [LarkAssignmentWorker, LarkCommandListener],
})
export class LarkModule {}
