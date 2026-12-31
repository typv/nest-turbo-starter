# Circle Lark bot

Circle can connect a regular Lark custom app bot to each workspace. When an issue is assigned or reassigned, Circle posts the issue identifier/title to that workspace’s configured group and mentions the assignee. It can also post the progress of [workspace targets](#workspace-targets) to any number of groups. Members can also mention the bot in that group to create or reassign an issue. The bot reads only messages that mention it. Notifications and these two commands do not use AI; an optional [AI agent](#ask-the-ai-agent), off by default, answers questions and carries out requests in natural language.

## Create the Lark app

1. In the [Lark Developer Console](https://open.larksuite.com/), create a company custom app in the tenant used by the workspace.
2. Enable the **Bot** capability and set its name and avatar.
3. Add the current Lark permission required to send group messages. The app does not need contact-directory access. Inbound events are needed only for [commands](#create-and-assign-issues-from-lark). To choose groups for [workspace targets](#workspace-targets) or [project servers](#project-servers), also add `im:chat:readonly`. Review the scope and release requirements in the Developer Console before releasing the app; a new permission works only after a new version is released.
4. Release a test version to the intended users and add the bot to the destination group.
5. Keep the App ID and App Secret available to the workspace admin. The App Secret is encrypted by Circle before it is stored.

Circle uses the official [`@larksuiteoapi/node-sdk`](https://github.com/larksuite/node-sdk) message API. GoClaw’s Lark adapter was reviewed for architecture only; no GoClaw code is copied or adapted. Its license is [CC BY-NC 4.0](https://github.com/nextlevelbuilder/goclaw/blob/28afa5b63e01a1fa7ee4c2bb22ac1eac0c26444f/LICENSE).

## Configure Circle

Each Circle workspace has its own Lark app/domain, group chat ID, enabled state, and member mappings. Workspaces can use the same app when they belong to the same Lark tenant and the bot is in each configured group. A workspace connected to another tenant needs its own app credentials. Circle never selects a group or member mapping from another workspace.

1. Sign in as that Circle workspace’s owner or admin and open **Workspace settings → Integrations**.
2. Select the Lark domain: `https://open.larksuite.com` for Lark Global or `https://open.feishu.cn` for Feishu China.
3. Enter the app ID, app secret, and destination group chat ID. To retain a saved secret, leave the secret field blank.
4. For each Circle member to mention, enter that user’s Lark `open_id` for the configured app/tenant. Confirm the ID in the Lark tenant before saving. Circle does not infer identity from a matching name or email.
5. Save the settings, then enable assignment notifications. App ID, secret, and group ID are required before enabling.

Lark `open_id` values are scoped to an app. If the workspace changes its Lark app or tenant, verify and update the member mappings. A missing mapping moves the queued event to **needs configuration** and Circle does not send a lookalike plain-text mention.

## Run the service

Lark is optional. Circle builds and runs without `LARK_INTEGRATION_ENCRYPTION_KEY`; assignment messages to Lark are unavailable until the integration is configured. To use Lark, set a stable 32-byte hexadecimal key in the deployment secret manager, generated for example with `openssl rand -hex 32`, and provide the same value to `project-service` and `lark-bot-service`. Keep a protected backup of this key: saved app secrets cannot be decrypted without it. Do not remove or rotate it while saved Lark credentials are in use without first re-encrypting them.

`project-service` listens for internal gRPC on port `3314` by default. `lark-bot-service` uses `GRPC_PROJECT_SERVICE_HOST` and `GRPC_PROJECT_SERVICE_PORT` to reach it; the default Compose host is `project-service`. Compose passes both services the encryption key and keeps the gRPC listener on the internal network.

For local development, provide these settings through your local environment configuration:

| Variable | Default | Used by |
|---|---|---|
| `LARK_INTEGRATION_ENCRYPTION_KEY` | required, 64 hex characters | project-service and lark-bot-service |
| `GRPC_PROJECT_SERVICE_HOST` | deployment-specific | both services; use `0.0.0.0` for local listener/client as required by the repo gRPC convention |
| `GRPC_PROJECT_SERVICE_PORT` | `3314` | both services |
| `LARK_BOT_SERVICE_APP_PORT` | `3305` | lark-bot-service HTTP health endpoint |
| `LARK_BOT_POLL_INTERVAL_MS` | `5000` | lark-bot-service outbox polling interval |
| `CIRCLE_WEB_URL` | `http://localhost:3001` | lark-bot-service, for links in target messages |

Build and start the services using the repository scripts:

```bash
pnpm --filter project-service build
pnpm --filter lark-bot-service build
pnpm --filter project-service start:dev
pnpm --filter lark-bot-service start:dev
```

For Compose, use the repository’s normal build/start workflow. Set the encryption key only when enabling Lark notifications. In production, `deploy.sh` builds and starts `lark-bot-service`; set the key in the server's `.env` first. Apply the project-service migration through the normal migration workflow after taking the database backup required by your deployment process.

The health endpoint is `/circle/lark-bot/health` on port `3305`. It reports worker state and the last successful poll/error code, with the target message worker under `targetDelivery`; it never includes app credentials or message payloads.

## Verify delivery

1. Assign a test issue to a member with a verified mapping. Confirm one group message includes the issue identifier/title and tags that member.
2. Reassign it to a different mapped member and confirm the new member is mentioned.
3. Edit another issue field without changing its assignee and confirm no assignment message is generated. Unassigning also does not send a message.
4. Configure another Circle workspace with a separate test group and mapping. Confirm its issue notifications go only to its own group.
5. Check the Integrations page’s delivery counts for pending, needs-configuration, and failed events. Correct a missing workspace mapping or integration and save to requeue blocked events.

Delivery uses a transactional outbox, leases, acknowledgements, and bounded retries. Each message carries the delivery id as Lark's `uuid`, so sending it again within one hour after a lost response does not create a duplicate. After that hour delivery is at-least-once.

Disable the workspace integration to stop new posts. Existing pending events remain available for review. Circle issue assignments and in-app notifications continue to work independently.

## Workspace targets

Workspace owners and admins open **Targets** → **Chat groups** → **Lark** → **Connect group** and choose from the groups the bot is in. This needs the workspace's Lark app to be configured and enabled, with the `im:chat:readonly` permission.

- A linked group receives messages only about the targets that choose it: every recorded result, reaching the target and, if turned on, daily reminders. The rules are in [telegram-bot-setup.md](./telegram-bot-setup.md#workspace-targets).
- The reminders of a target can tag workspace members who have an `open_id` under **Member mentions**. Someone whose `open_id` is removed later is no longer tagged; the reminder is still sent. If Lark rejects the tags, the message is sent again with plain names. A person must be in the group to be notified.
- Turning the workspace's Lark integration off stops these messages and cancels the unsent ones.
- After changing the Lark app, check that the new bot is in each linked group and update every `open_id`.

A group that cannot receive messages is marked *Needs attention* and its unsent messages are cancelled. Other groups are not affected:

| `lastErrorCode` | Meaning | Fix |
|---|---|---|
| `lark_230002`, `lark_230034` | The bot is not in the group, or the group is gone | Add the bot back, then **Re-enable** |
| `lark_230018`, `lark_230035` | The group does not let the bot post | Allow it to post, then **Re-enable** |
| `lark_230006`, `lark_230027`, `lark_99991672` | The app has no bot capability or may not send messages | Fix it in the Developer Console, release a new version, then **Re-enable** |
| `lark_230075` | Encrypted group | Use another group |
| `lark_auth` | Wrong App ID or App Secret | Correct them in **Integrations**; saving re-enables the groups |

Rate limits and Lark outages are retried until the message is sent. Unknown errors are given up after 10 attempts.

## Recurring tasks

Reminders of [recurring tasks](./telegram-bot-setup.md#recurring-tasks) use the same linked groups, `open_id`s and error codes as targets. Tags follow the same rules: people without an `open_id` or no longer in the workspace are left out, and the message is still sent.

## Project servers

A project's **Settings** tab → **Connect Lark group** links groups that are told when a server of the project goes down or comes back, and only that. Project managers, not only workspace admins, can do this, and they see the names of all groups the bot is in. Whom the bot tags, and what happens when a group does not let it tag everyone, is described in [project-uptime.md](./project-uptime.md#tagging-people).

The requirements and the *Needs attention* codes above apply to these groups as well.

## Create and assign issues from Lark

Members mention the bot in the workspace's configured group:

| Message | Result |
|---|---|
| `@bot tạo <title> @assignee` | Creates an issue in the workspace's default team. The assignee is optional; following lines become the description. `tao` and `create` also work. |
| `@bot giao <identifier> @assignee` | Reassigns an existing issue of this workspace. `assign` also works. |

The bot replies with the result and a link, and mentions the assignee. That reply replaces the usual assignment message, so the group is not told twice.

Setup, on the same Lark app:

1. **Events & Callbacks**: set the subscription mode to **long connection** and add the event `im.message.receive_v1`. `lark-bot-service` opens the connection itself, so no public URL is needed.
2. **Permissions**: add `im:message.group_at_msg:readonly` (messages that mention the bot). Release a new app version.
3. In **Workspace settings → Integrations**, choose the team for new issues.

Commands run as the Circle member mapped to the sender's `open_id`, with that member's access. Unmapped senders and assignees are refused, and a group can only reach issues of its own workspace. Lark can deliver an event more than once; executed message ids are stored in `lark_command_receipts` so each message runs once.

Lark sends each event to only **one** of an app's open connections. Do not run a local `lark-bot-service` against the app that production uses: use a separate test app, or commands will be split between the two.

## Ask the AI agent

With the agent on, members mention the bot in the configured group and write naturally, in Vietnamese or English:

| Message | Result |
|---|---|
| `@bot tuần này team Core còn việc nào quá hạn?` | Answers from the workspace's current data. |
| `@bot dự án Website đang tới đâu rồi?` | Summarizes the project. |
| `@bot tạo issue "Sửa lỗi đăng nhập", giao cho @Khôi, hạn thứ Sáu` | Creates the issue and replies with its link. |
| `@bot chuyển CAP-12 sang Done và để ưu tiên cao cho CAP-15` | Changes both issues and lists the changes. |
| `@bot tháng này còn việc định kỳ nào chưa làm?` | Lists the recurring tasks that are not done. |
| `@bot đánh dấu đã đóng tiền VPS` | Marks the task as done in its current period. |
| `@bot xoá CAP-20` | Lists the action and waits for confirmation. |

The agent works with issues, projects, teams, cycles, labels, views, initiatives, costs, targets, recurring tasks and documents, and can read uptime. It cannot create or join workspaces, or invite or edit workspace members. It can create, edit and tick off recurring tasks, but deleting one or choosing its reminders is done in the web app. It does not answer private chats.

### Turn it on

The Lark app needs the setup from [Create and assign issues from Lark](#create-and-assign-issues-from-lark); no other Lark permission is required.

1. Set the provider in the server's `.env` and recreate the bot with `docker compose up -d lark-bot-service` (`docker compose restart` does not reload `.env`). In production, pass both files as `deploy.sh` does: `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d lark-bot-service`.

   | Variable | Default | Purpose |
   |---|---|---|
   | `AI_API_KEY` | empty | Provider key. Empty turns the agent off for every workspace. |
   | `AI_BASE_URL` | `https://api.deepseek.com` | OpenAI-compatible endpoint. |
   | `AI_MODEL` | `deepseek-flash` | Model name; it must support tool calling. |
   | `AI_DAILY_TURN_LIMIT` | `200` | Messages each workspace may send to the bot in any 24 hours. |
   | `MCP_SERVER_URL` | set by Compose | `mcp-server` endpoint; outside Compose use `http://localhost:3307/mcp`. |

2. As the workspace's owner or admin, open **Workspace settings → Integrations**, turn on **AI assistant in the Lark group** (**Trợ lý AI trong nhóm Lark**) and save. It is off by default in every workspace, and needs **Enable assignment notifications** to be on.

### Configure the assistant

Owners and admins set how the assistant behaves under **Workspace settings → Integrations → AI assistant settings** (**Cấu hình trợ lý AI**). It has its own save button, belongs to one workspace, and applies from the next message without a restart. A workspace that never saved it keeps the default behavior.

| Setting | What it does | Enforced by |
|---|---|---|
| **Instructions** | Text added after the built-in prompt, which can be read there but not changed. | The AI, which can miss it |
| **Rules** | Short sentences added to the prompt; each can be switched off. | The AI, which can miss it |
| **Topic limit** | A short AI request first decides whether the message is within the scope you describe. If not, the bot sends your refusal and stops: no PM data is read and nothing is remembered. The scope is also in the prompt. | Code stops the message, but the AI decides what is unrelated |
| **Permissions** | *Allow*, *Ask first* or *Off* for each action. Deletions and membership changes can only be *Ask first* or *Off*. Checked again when the sender confirms. | Code |
| **Before creating** | Fields that must have a value before an issue, project or initiative is created; the bot asks for what is missing. | Code checks that there is a value, not that the sender gave it |
| **After a change** | What the assistant does next when an action succeeds, once per message. These steps follow the same permissions. | The AI, which can miss it |

- When the topic check fails, takes over 8 seconds or is unsure, the message is answered. If a question about work is refused, describe that kind of question in the scope.
- A refused message still counts toward `AI_DAILY_TURN_LIMIT`. The check adds one short model request to each message, except to a `đồng ý` or `huỷ` that answers a waiting confirmation.
- `@bot tạo` and `@bot giao` follow *Off* and the required fields while the workspace switch is on, also when the AI is down. They cannot give a due date or most other fields, so requiring one makes `@bot tạo` refuse. They do not wait for *Ask first*, because the sender typed the exact command.
- Do not write secrets in these settings: they are sent to the AI provider with every message.

After changing the check's prompt or the model, run `pnpm --filter lark-bot-service eval:topic-guard` with `AI_API_KEY`, `AI_BASE_URL` and `AI_MODEL` set. It asks the provider about sample messages three times each and fails if a work message is refused.

### Data and access

- **Sent to the AI provider:** the message that mentions the bot, the sender's recent conversation with it, the names of linked members, the assistant settings of the workspace, and the PM data the agent reads to answer. App secrets and access tokens are not sent. Check the provider's data policy before turning the agent on.
- **Access:** the agent acts as the Circle member mapped to the sender, with that member's access, and only within that group's workspace. Unmapped senders are refused.
- **Visibility:** everyone in the group can read the answers, including data that only the sender can open in Circle.

### Confirmation

Deletions, other actions that Circle marks as needing confirmation, and changes to team or project members do not run at once. The bot lists them and waits for the **same sender** to reply within 10 minutes:

- `@bot đồng ý` runs the listed actions.
- `@bot huỷ` drops them.

One message can make at most 5 changes without confirmation; beyond that, the changes wait for confirmation too.

### Limits

- 8 model calls and 90 seconds per message, one message at a time per sender.
- `AI_DAILY_TURN_LIMIT` messages per workspace in any 24 hours. `tạo` and `giao` commands count too, but keep working after the limit.
- The bot remembers each sender's last 10 turns for 30 minutes. This memory and pending confirmations are kept in process and lost when `lark-bot-service` restarts; ask again after a restart.

### When the AI is off or down

If `AI_API_KEY` is empty, the workspace switch is off, the daily limit is reached, or the provider cannot be reached, `@bot tạo …` and `@bot giao …` still work as described above, within the [permissions and required fields](#configure-the-assistant) of the workspace. If the provider fails after a change was made, the bot reports what was done instead of running the message again. Assignment notifications never depend on the AI.

### Change the provider

Any provider with an OpenAI-compatible Chat Completions API and a model that supports tool calling works. Set `AI_BASE_URL`, `AI_MODEL` and `AI_API_KEY`, then recreate `lark-bot-service`. Try a question, a change and a deletion in a test group first: models differ in how well they use tools.

### Troubleshooting

| Symptom | Check |
|---|---|
| The bot only understands `tạo` and `giao` | `AI_API_KEY` is set in the running container, the workspace switch is on and saved, and the provider is reachable with a valid key, model name and credit. |
| The bot says the sender is not linked | Add the sender's `open_id` under **Member mentions**. |
| The bot cannot find an issue or project | The sender has access to it in Circle, and it belongs to this group's workspace. |
| The agent stops answering for the whole workspace | It reached `AI_DAILY_TURN_LIMIT` for the last 24 hours. |
| The bot refuses a question about work | Describe that kind of question under **Topic limit**, or switch the limit off. |
| The bot says an administrator turned an action off, or asks for missing information | **Permissions** and **Before creating** in the assistant settings. |
| `đồng ý` does nothing | It came from another member, after 10 minutes, or after a restart. Send the request again. |
| Questions fail while the provider works | `mcp-server` is running and `MCP_SERVER_URL` is reachable from `lark-bot-service`. |

`lark-bot-service` logs tool names, durations and token counts, never message text or keys.

## Read group history → create issues ("Tạo task từ Lark")

The project header has a **Tạo task từ Lark** button: it reads the recent messages of the configured group chat and turns each ticked message into an issue in the current project (message text → issue title + description; no AI involved).

- Extra Lark scope required on the same app: **`im:message:readonly`** (or `im:message`). Without it the endpoint answers `Lark message history unavailable (code 99991672)`.
- The bot must be a member of the configured group (it already is, for assignment notifications).
- Endpoint: `GET /circle/api/workspaces/:workspaceId/lark-integration/messages?startTime=&endTime=&pageSize=` (epoch seconds, `startTime` defaults to 72h before `endTime`). Returns `{ chatId, hasMore, messages: [{ id, msgType, senderId, senderType, createTime, text }] }`.
- Text messages and rich-text (`post`) messages are flattened to plain text; other types come back as `[msg_type]` and are filtered out in the UI.
