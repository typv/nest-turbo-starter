# Telegram notifications

Each project can post its activity to one or more Telegram groups, and each workspace can post the progress of its targets. One Circle bot serves every workspace; groups are linked to a project or a workspace with a one-time code, so nobody pastes chat IDs. A group can be linked to both; the links are independent.

## How it works

1. A project activity (or an issue activity in that project) is saved by `project-service`. In the **same transaction** it writes one `integration_events` row and one `integration_deliveries` row for each active Telegram group of that project whose event filter includes the event type. If the activity rolls back, nothing is queued.
2. `telegram-bot-service` claims ready deliveries over gRPC (`ClaimIntegrationDeliveries`), sends them with the Bot API `sendMessage` (HTML, escaped, no link previews), then acknowledges or fails them.
3. Each group receives its messages in order and is isolated: a group that is rate limited or broken never delays other groups.
4. A bulk edit from the issue list (one `X-Circle-Bulk-Operation-Id`) arrives as one summary message per group.

Delivery is at-least-once. A crash between Telegram accepting a message and the acknowledgement can send that message twice.

## Setup

1. In Telegram, talk to [@BotFather](https://t.me/BotFather): `/newbot`, pick a name and a username ending in `bot`. Copy the token.
2. Optional but recommended: in BotFather, keep **Group Privacy** enabled. The bot only needs commands (`/link`) and membership changes, which it receives with privacy mode on.
3. Set the environment (see `.env.example`):

| Variable | Service | Purpose |
|---|---|---|
| `TELEGRAM_BOT_TOKEN` | telegram-bot-service | Bot token. Secret: keep it in the deployment secret manager. Never logged or stored in the database. |
| `TELEGRAM_BOT_USERNAME` | project-service | Bot username without `@`, shown in the link dialog. |
| `CIRCLE_WEB_URL` | telegram-bot-service | Public web URL used for links in messages (default `http://localhost:3001`). |
| `TELEGRAM_BOT_SERVICE_APP_PORT` | telegram-bot-service | Health endpoint port (default `3306`). |
| `TELEGRAM_BOT_POLL_INTERVAL_MS` | telegram-bot-service | Delivery claim interval (default `3000`). |

4. Run migrations for `project-service` (`Migration20261201090100` creates the `integration_*` tables, `Migration20261229150000` and `Migration20261230120000` the `target*` tables, `Migration20261231140000` the `recurring_task*` tables), then start `telegram-bot-service`. In production, `deploy.sh` does both; set the variables above in the server's `.env` before deploying.

**Run exactly one replica.** Telegram allows one `getUpdates` consumer per bot; a second instance (or a webhook set on the bot) makes both log `Another getUpdates consumer or a webhook is active` and back off. Delivery itself is safe with several workers, but linking needs one.

Without a token the service still starts and reports `configured: false`; activity keeps queueing and is delivered once a token is set. Sent, failed and cancelled rows are purged after 30 days; pending rows are kept until delivered.

## Linking a group

Allowed for workspace owners/admins, team leads/admins of the project's teams, and the project lead. Other members see the list read-only.

1. Project → **Settings** tab → **Connect group**. A code valid for 10 minutes is shown (`/link ABCD2345`). At most 10 codes per project per hour.
2. Add the bot to the group, then send the command in the group. The bot replies `Connected to <project>`; the dialog closes when the group appears.
3. Expand a group to choose its events. Defaults: project deleted, project update posted, milestone added/completed, [server down and back](./project-uptime.md#alerts), issue created, status changed, assignee changed, new comment.

A code works once and only for the project or workspace it was created for. `/link` sent in a private chat gets instructions instead.

## Workspace targets

Only workspace owners and admins manage this. Lark groups can follow targets too: see [lark-bot-setup.md](./lark-bot-setup.md#workspace-targets).

1. **Targets** → **Chat groups** → **Connect group**, then send the `/link` command as above (at most 10 codes per workspace per hour). The bot confirms in Vietnamese, the language of all target messages.
2. On each target, click the bell line and choose its groups. Once a group is chosen, turn on **Remind every day** to add times and people to tag (tagged on Lark only).

A target sends messages only to its own groups. A new target has none, and a newly linked group is in no target until it is chosen there.

| Event | Sent when |
|---|---|
| `target.progress` | A result is recorded |
| `target.reached` | A recorded result takes the target from below its value to at least its value |
| `target.reminder` | A reminder time of the target passes while it is running and not reached |

Editing a target, deleting a result and archiving send nothing.

People can be tagged in reminders on Lark only; [server alerts](./project-uptime.md#tagging-people) tag on Telegram too.

`project-service` checks the times every minute in the workspace's time zone (default `Asia/Ho_Chi_Minh`, set under **Chat groups**):

- Each target sends its own message, also when several share a time and a group.
- A time is sent once per target, also after a restart. If several times passed while the service was down, only the latest is sent.
- Saving notifications or the time zone never sends a time that has already passed.
- With no active group, the time is skipped, not postponed.
- While a group is unreachable, a new reminder replaces the unsent one of the same target (`superseded`). Messages about recorded results are all kept.

**Upgrading from one reminder schedule per workspace:** `Migration20261230120000` gives every existing target the schedule and all Telegram groups of its workspace, so nothing changes until a target is edited.

**Rolling back `project-service`:** to a version with one reminder schedule per workspace, first run `down` of that migration. The schedule gets every time at which a target reminded a Telegram group. The choices per target are lost, all Lark groups are paused and their unsent messages cancelled.

**Rolling back the bot:** a `telegram-bot-service` older than target messages cannot render them and drops them. Pause the workspace's groups before rolling the bot back, and resume them afterwards.

## Recurring tasks

**Recurring tasks** lists work that comes back every day, month or year, such as paying a bill. Every member except guests can tick a period off; only owners and admins create, edit and delete tasks and choose who is reminded. Lark groups can be reminded too, and only there are people tagged.

1. Link a group under **Chat groups**, the same groups as for targets.
2. On the task, click the bell line, choose the groups and set the times.

`recurring.reminder` is sent at each of those times while the task is not done:

| Repeats | Reminded |
|---|---|
| Every day | On the day itself |
| Every month, every year | From 3 days before the due date, then every day until it is done or the reminders of the next period start |

- A due day that a month does not have (29–31) is its last day.
- Ticking a period cancels its unsent reminder; unticking it reminds again from the next time.
- Times, time zone, missed times and unreachable groups work as for targets.
- The event is not part of a group's event filter, because each task names its groups. Groups that were linked earlier need no migration.
- Deleting a task deletes its history.

**Rolling back:** a bot older than these messages drops them. To roll `project-service` back, run `down` of `Migration20261231140000`: it cancels the unsent reminders and deletes the tasks with their history.

## Health and troubleshooting

`GET /circle/telegram-bot/health` returns worker and poller state only (no token, chat IDs or message text).

Group status in the UI:

| `lastErrorCode` | Meaning | Fix |
|---|---|---|
| `bot_removed`, `telegram_403` | Bot was removed or cannot post | Add the bot back (with permission to send messages), then **Re-enable** |
| `telegram_chat_not_found` | Chat no longer exists | Link the group again |
| `telegram_no_rights` | Bot is in the group but may not post (restricted, read-only, closed topic) | Allow the bot to send messages, then **Re-enable** |
| `telegram_429` | Rate limited | Retries automatically after `retry_after` |
| `telegram_401` | Token invalid/revoked | Fix `TELEGRAM_BOT_TOKEN`; deliveries keep retrying |
| `telegram_network`, `telegram_5xx` | Telegram unreachable | Retries with backoff (10 s doubling, max 5 min), never given up |

Errors that are not about Telegram availability (an unexpected exception in the adapter) are retried with backoff up to 1 h and given up after 10 attempts. A single message Telegram rejects as malformed (`telegram_400`) is skipped; later messages continue.

A group upgraded to a supergroup is followed automatically (`migrate_to_chat_id`). When the bot is removed, the group is marked *Needs attention* and its pending backlog is cancelled so it does not flood the group when re-enabled.

## Data

| Table | Contents |
|---|---|
| `integration_subscriptions` | Project or workspace (`scope_type`) ↔ chat, event filter, status. Unique per channel + scope + chat. |
| `integration_events` | One row per published activity: type, actor, rendered summary, link path. |
| `integration_deliveries` | One row per event × subscription: status, attempts, lease, next attempt. |
| `integration_link_codes` | SHA-256 of each code, scope, expiry, used time. Plain codes are never stored. |
| `target_notification_configs` | Groups, reminder times, people to tag and the last sent time of each target. The time zone is in `target_reminder_settings`. |
| `recurring_tasks` | Name, due date, groups, reminder times, people to tag and the last sent time of each recurring task. |
| `recurring_task_completions` | Who completed which period, and when. A period without a row is not done. |

The `integration_*` tables are shared by the channels `telegram` and `lark`, so another chat adapter only needs a new claiming service.
