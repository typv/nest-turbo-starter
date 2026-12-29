import { Module } from '@nestjs/common';
import { AgentModelClient } from './agent-model-client';
import { AgentRunner } from './agent-runner';
import { AgentSessionStore } from './agent-session-store';
import { AgentToolsClient } from './agent-tools';
import { AgentTurnService } from './agent-turn.service';

@Module({
  providers: [
    AgentModelClient,
    AgentRunner,
    AgentSessionStore,
    AgentToolsClient,
    AgentTurnService,
  ],
  exports: [AgentTurnService],
})
export class AgentModule {}
