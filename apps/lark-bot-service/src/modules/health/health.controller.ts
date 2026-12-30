import { Controller, Get } from '@nestjs/common';
import { LarkAssignmentWorker } from '../lark/lark-assignment-worker';
import { LarkCommandListener } from '../lark/lark-command-listener';
import { LarkDeliveryWorker } from '../lark/lark-delivery-worker';

@Controller('health')
export class HealthController {
  constructor(
    private readonly worker: LarkAssignmentWorker,
    private readonly commands: LarkCommandListener,
    private readonly targetWorker: LarkDeliveryWorker,
  ) {}

  @Get()
  getHealth() {
    return {
      ...this.worker.getHealth(),
      ...this.commands.getHealth(),
      targetDelivery: this.targetWorker.getHealth(),
    };
  }
}
