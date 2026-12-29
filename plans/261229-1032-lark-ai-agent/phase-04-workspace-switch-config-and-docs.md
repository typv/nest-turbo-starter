---
phase: 4
title: "Workspace switch, config and docs"
status: completed
priority: P1
effort: ""
dependencies: [2, 3]
---

# Phase 4: Workspace switch, config and docs

## Goal
Admins turn the agent on per workspace knowing data goes to an AI provider; deploys configure it safely.

## Files to Modify
- `apps/project-service/src/modules/lark-integration/dto/update-lark-integration.dto.ts`, `lark-integration.service.ts` (`agentEnabled` in settings)
- `apps/web/components/common/settings/integrations.tsx`, its API type, `messages/{en,vi}` (switch, off by default, with the data notice)
- `docker-compose.yml` (`lark-bot-service`: `MCP_SERVER_URL=http://mcp-server:3307/mcp`, `depends_on: mcp-server`), `.env.example`
- `docs/lark-bot-setup.md` (it says the bot "does not use an agent/LLM"; add setup, examples, confirmation, limits, changing provider)

## Environment
| Variable | Default |
|---|---|
| `AI_API_KEY` | empty = agent off |
| `AI_BASE_URL` | `https://api.deepseek.com` |
| `AI_MODEL` | `deepseek-flash` |
| `AI_DAILY_TURN_LIMIT` | `200` |

## Success Criteria
- [ ] Only workspace owner/admin can change the switch.
- [ ] Without `AI_API_KEY` everything behaves as today.
- [ ] Web tests, lint and types pass; page checked in both languages.
- [ ] `docker compose config` valid; `/health` reports whether the agent is configured, never the key.
