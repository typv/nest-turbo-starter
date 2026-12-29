---
title: "Lark AI agent"
description: "Members ask about projects and give commands to the Lark bot in natural language; the bot calls the existing PM tools as that member."
status: in-progress
priority: P1
effort: ""
tags: [feature, backend, frontend, api, auth]
blockedBy: []
blocks: []
created: 2026-12-29
---

# Lark AI agent

## Overview

The Lark bot gains an agent that answers questions about projects and carries out commands by calling PM functions. It reuses the tools of `mcp-server`. The model is DeepSeek for now and is replaced through configuration.

## Contract

- **Outcome:** in the workspace's Lark group, `@bot <câu hỏi hoặc yêu cầu>` returns a correct answer or performs the change and links to it.
- **Constraints:** acts with the sender's PM access, in that group's workspace only; deletes, bulk changes and membership changes need the sender's confirmation, enforced by code; a redelivered message runs once; `tạo`/`giao` keep working without the AI; opt-in per workspace because PM data goes to the AI provider; keys only in `.env`.
- **Non-goals:** private chat with the bot, messages that do not mention it, inviting members or creating workspaces, costs/targets/documents (no tools yet), the web agent panel, scheduled reports.
- **Acceptance:** see Success Criteria.

## Key decisions

| Decision | Choice | Why |
|---|---|---|
| Who runs the loop | `lark-bot-service` | Claude Managed Agents (first choice) only runs Claude; the user uses DeepSeek |
| Provider | OpenAI-compatible client, three env values | User wants to change it later; no plugin layer |
| Functions | `mcp-server` over the internal network | Already deployed and permission-checked by project-service |
| Identity | 5-minute workspace-scoped token from project-service | API keys are stored only as hashes, and reach every workspace of the member |
| Memory | In process, per sender | One bot instance; losing it is safe; no new table |
| Model | Start with `deepseek-flash` | About 4x cheaper than `deepseek-v4-pro`; phase 5 decides on evidence |

**Extension trace (next provider, e.g. Claude or OpenAI):** stable = tools, policy, session, replies, RPC. Changes = three env values, or `agent-model-client.ts` if the format differs. Proof = the runner's tests use a fake client, so nothing else knows the provider.

## Phases

| # | Phase | Status |
|---|-------|--------|
| 1 | [Team management permission](./phase-01-start.md) | Deferred by the user |
| 2 | [Scoped agent access](./phase-02-scoped-agent-access.md) | Done |
| 3 | [Agent loop](./phase-03-agent-loop-in-lark-bot-service.md) | Done |
| 4 | [Switch, config, docs](./phase-04-workspace-switch-config-and-docs.md) | Done |
| 5 | [Local verification](./phase-05-local-verification.md) | In progress: scripted model done, DeepSeek waits for a key |

Order: 2 → 3 → 4 → 5, one PR. Phase 1 is a separate PR, later. Until then any member can manage teams on the web, and so through the bot; the bot asks for confirmation first.

## Success Criteria

- [ ] 10 sample questions match PM data.
- [ ] Create, assign, change status, due date and priority by natural sentence.
- [ ] Nothing outside the sender's access or the group's workspace is readable or changeable.
- [ ] No held action runs without the sender's confirmation, including when issue text tries to instruct the bot.
- [ ] Redelivery causes no second change.
- [ ] With the AI off or down, behaviour is today's.

## Accepted risks

- Everyone in the group reads the answers, including data only the sender can open.
- Issue text could steer the model into up to 5 unconfirmed edits (never deletes); every change is listed in the reply.
- If the bot restarts mid-turn, the request is lost rather than repeated.

## Rollback

Turn the workspace switch off, or clear `AI_API_KEY` and recreate the bot container (a restart does not reload `.env`). The migration only adds a column.

## Sources

DeepSeek docs read 2026-12-29: [thinking mode](https://api-docs.deepseek.com/guides/thinking_mode), [pricing](https://api-docs.deepseek.com/quick_start/pricing). MikroORM [filters](https://github.com/mikro-orm/mikro-orm/blob/master/docs/docs/filters.md).

## Unresolved questions

1. Accept removing the account-role rule for team management (phase 1, deferred)?
2. Accept sending PM data to DeepSeek for workspaces that turn the agent on?
