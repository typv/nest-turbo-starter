---
phase: 2
title: "Scoped agent access"
status: completed
priority: P1
effort: ""
dependencies: [1]
---

# Phase 2: Scoped agent access

## Goal
The bot can call the existing MCP tools as the linked member, for one workspace, for a few minutes, with nothing reusable elsewhere.

## Files
- Modify: `libs/common/src/grpc/proto/project.proto`, `libs/common/src/grpc/project-grpc.interface.ts`
- Create: `apps/project-service/src/modules/auth/agent-token.ts` (+ spec)
- Modify: `apps/project-service/src/modules/auth/guards/api-key-or-jwt-auth.guard.ts`
- Create: `apps/project-service/src/modules/lark-integration/lark-agent.service.ts` (+ integration test)
- Modify: `lark-integration.grpc.controller.ts`, `lark-integration.module.ts`, `workspace-lark-integration.entity.ts`
- Create: migration adding `workspace_lark_integrations.agent_enabled boolean not null default false`
- Modify: `apps/mcp-server/src/modules/tools/tool-registration.util.ts` (+ spec)

## Design
**Token.** `circle_agent_<jwt>`, 5 min, claims `sub` (member id) and `workspaceId`. Signed with a key derived from `JWT_SECRET` (HMAC with a fixed label), so stripping the prefix does not give a normal session token for any service. `mcp-server` already accepts any `circle_` bearer and forwards it, so its auth does not change.

**Workspace scope.** A member's access spans all their workspaces, and about 100 queries read memberships directly, so scoping one helper is not enough. When the guard sees an agent token it adds a MikroORM global filter to the request's EntityManager for `Workspace` (`id`), `WorkspaceMember` and `Team` (`workspaceId`). Filters are copied to forks, so transactions are covered. They do **not** apply to raw SQL or to a QueryBuilder without `applyFilters()`: check `documents-access.ts`, `target-totals.ts` and `integration-delivery.service.ts` (none is behind an exposed tool today).

**Exposed routes.** The guard also refuses agent tokens on `auth`, `api-keys` and workspace create/join/invite routes, whatever the bot asks for.

**RPC `BeginLarkAgentTurn`**(workspace_id, group_chat_id, message_id, sender_open_id): in one transaction checks integration + `agent_enabled` + sender mapping + the daily limit (count of today's `lark_command_receipts` of the workspace), inserts the receipt, and returns the token, member name, default team and the linked members (member id, name, open id). Statuses: `ok`, `duplicate`, `rejected` with `agent_disabled`, `daily_limit` or the existing codes.

**MCP schemas.** 12 of the 69 tools publish an **empty** input schema, because the MCP SDK drops top-level discriminated unions: `team_manage_member`, `issue_manage_subscription`, `issue_manage_reaction`, `issue_manage_relation`, `project_manage_subscription`, `project_manage_update`, `project_manage_milestone`, `cycle_manage_settings`, `cycle_manage_calendar_subscription`, `label_manage_group`, `initiative_manage_update`, `initiative_manage_update_reaction`. In `registerJsonTool`, publish a flat object (`action` enum + optional fields) and validate with the original union inside the handler. This also fixes them for Claude/Cursor users.

## Steps
1. **Spike first:** integration test with one member in workspaces A and B; with a token for A, `GET /issues`, `GET /issues/:idOfB`, `PATCH /issues/:idOfB`, `GET /projects`, `GET /workspaces` return nothing of B. If the filter misses paths, stop and redesign before continuing.
2. Token + guard, with tests: expired, tampered, prefix stripped, refused routes.
3. Migration, entity, RPC, with tests: duplicate message, unlinked sender, disabled, daily limit.
4. Flat schemas for the 12 tools; a test that every registered tool publishes at least its required fields.

## Success Criteria
- [ ] Two-workspace test covers every tool family the bot exposes, reads and writes.
- [ ] API keys and normal sessions behave as before (existing tests pass).
- [ ] Migration runs up and down.
