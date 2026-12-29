import { Controller, Get } from '@nestjs/common';
import { LarkAssignmentWorker } from '../lark/lark-assignment-worker';
import { LarkCommandListener } from '../lark/lark-command-listener';

@Controller('health')
export class HealthController {
  constructor(
    private readonly worker: LarkAssignmentWorker,
    private readonly commands: LarkCommandListener,
  ) {}

  @Get()
  getHealth() {
    return { ...this.worker.getHealth(), ...this.commands.getHealth() };
  }
}
