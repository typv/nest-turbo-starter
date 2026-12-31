# Server uptime and alerts

`project-service` calls the servers of each project every minute, keeps their uptime, and tells the project's chat groups when one goes down or comes back.

## Monitored servers

Workspace owners and admins, the lead and admins of the project's team, and the project lead add servers on the **Uptime** tab of a project or on the workspace's **Uptime** page. A project has at most 10. Members see the state and the host; only managers see the full address, because it can contain a token.

- A check is a `GET` that follows no redirect. A 2xx or 3xx answer within 10 seconds is up; anything else is a failure.
- A server is **down** after 3 failures in a row and up again after one success. An outage starts at its first failure.
- Uptime is the share of successful checks in 24 hours, 7 days and 30 days, rounded down. Results and finished outages are kept for 90 days.
- Every failed check is kept for 90 days with its time, reason and duration. Successful checks are only counted per hour.
- Changing the address, pausing and resuming start over. An open outage ends then without an "is back" message.
- Only public addresses can be monitored. If a firewall protects a server, allow the public IP address of the Circle server.
- When Circle itself has no internet connection, the round is left out instead of counting as an outage.

### Finding out why uptime dropped

Click a server to see how many calls failed in the last 24 hours, 7 days or 30 days, when, and why. This includes single failures that never made the server count as down. Everyone who sees the server sees its details.

For each failure, managers also see the first 1,000 characters the server answered, or the error of the system when there was no answer. Members do not, because an answer can repeat the address with its token. Answers that are not text are left out.

**Without details** lists failures counted before Circle kept each one. Only their hour is known.

**Circle cannot report its own outage.** Monitor `project-service` from outside.

## Alerts

| Event | Sent when | Tags people |
|---|---|---|
| `project.server_down` | An outage is recorded: about 2–3 minutes after the server stops answering | Yes |
| `project.server_recovered` | The server answers again | No |

Each event is sent once per group, in Vietnamese. There are no repeats while a server stays down. The event is saved in the same transaction as the outage and uses the delivery queue of [Telegram](./telegram-bot-setup.md) and [Lark](./lark-bot-setup.md#project-servers), so a restart neither loses nor repeats it. Messages name the host, never the full address.

Connect groups in the project's **Settings** tab. Lark groups receive only these two events; Telegram groups can turn them off in their event list. Telegram groups linked before these events existed do not have them turned on.

### Tagging people

**Project alerts**, on the **Uptime** tab and next to each project on the workspace's **Uptime** page, sets whom to tag for the servers of the project. Nobody is tagged until someone is chosen. People can be chosen once the project has an active chat group.

The bell of a server gives it **its own alerts**, which replace those of the project: with nobody chosen there, nobody is tagged. Turning them off makes the server follow the project again. The chat groups are the same for all servers of a project.

| | Lark | Telegram |
|---|---|---|
| Account | `open_id` under **Workspace settings → Integrations → Member mentions** | Username under **Workspace settings → Integrations → Telegram usernames** |
| Everyone in the group | Yes, if the group lets the bot do it | Not possible for bots |
| Person without an account | Named without a tag | Named without a tag |

- A person must be in the group to be notified. People who have left the workspace are left out.
- When Lark refuses the message, it is sent again without the tag for everyone, and then without any tag. The group still gets the message once.
- A change of username in Telegram has to be made in Circle too.

## Data

| Table | Contents |
|---|---|
| `project_monitors` | Address, state, last result and own alerts (`alerts`, null when it follows the project) of each server |
| `project_monitor_hours` | Checks and failures per server and hour |
| `project_monitor_failures` | Time, reason, duration and start of the answer of each failed check |
| `project_monitor_incidents` | Outages |
| `project_monitor_alerts` | Whom to tag, per project |
| `workspace_telegram_members` | Telegram usernames of members, per workspace |

**Deploying:** update `lark-bot-service` and `telegram-bot-service` together with `project-service`. An older bot cannot render these events and drops them.
