---
phase: 1
title: "Team management permission"
status: pending
priority: P1
effort: ""
dependencies: []
---

# Phase 1: Team management permission

Own branch and PR: a security fix that stands without the agent.

## Goal
Only the workspace owner/admins and the team's lead/admin can manage a team. Today `memberRole === 'Admin'` also passes, and every self-registered account has the account role `Admin` (`auth.service.ts` `signUp`).

## Files to Modify
- `apps/project-service/src/modules/teams/teams.service.ts` (`assertTeamManager` ~L82, `findOne.canManageMembers` ~L241, callers ~L343-420)
- `apps/project-service/src/modules/teams/teams.controller.ts` (`@User('role')` arguments that become unused)
- `apps/project-service/src/modules/teams/teams-permissions.spec.ts`

## Steps
1. Failing tests first: account role `Admin` + workspace role `Member` cannot update a team, add or remove its members, and gets `canManageMembers: false`.
2. Remove the account-role condition; rely on `canManageTeamRole(workspaceRole, teamRole)` and `workspace.ownerId`.
3. Remove the parameters this leaves unused.
4. Update tests that asserted the old behaviour (commit 8a3455a added it on purpose; the user must accept the reversal).

## Success Criteria
- [ ] Tests from step 1 pass; owner, workspace admin and team lead still manage.
- [ ] `pnpm --filter project-service test` and `check-types` pass.

## Risk
Members who manage teams only through the old rule lose it. In `capylabs`, that is everyone except the owner and team leads. Tell the owner before release.
