import { Migration } from '@mikro-orm/migrations';

/** Replaces the single reminder schedule of a workspace with notifications per target. */
export class Migration20261230120000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`
      create table "target_notification_configs" (
        "target_id" varchar(255) not null,
        "workspace_id" varchar(255) not null,
        "group_ids" jsonb not null,
        "reminders_enabled" boolean not null,
        "times" jsonb not null,
        "mention_member_ids" jsonb not null,
        "last_slot" varchar(16) not null,
        "updated_by" varchar(255) not null,
        "updated_at" timestamptz not null,
        primary key ("target_id")
      );
    `);
    this.addSql(
      `create index "target_notification_configs_workspace_id_index" on "target_notification_configs" ("workspace_id");`,
    );
    // Only the time zone is still written; the other columns stay for the previous release.
    this.addSql(`
      alter table "target_reminder_settings"
        alter column "enabled" set default false,
        alter column "times" set default '[]',
        alter column "last_slot" set default '';
    `);
    // Every target was sent to every group of its workspace. Paused groups are included:
    // they received messages again once resumed.
    this.addSql(`
      insert into "target_notification_configs"
        ("target_id", "workspace_id", "group_ids", "reminders_enabled", "times",
         "mention_member_ids", "last_slot", "updated_by", "updated_at")
      select t."id", t."workspace_id",
        coalesce((
          select jsonb_agg(g."id"::text order by g."created_at", g."id")
          from "integration_subscriptions" g
          where g."channel" = 'telegram' and g."scope_type" = 'workspace'
            and g."scope_id" = t."workspace_id"
        ), '[]'::jsonb),
        coalesce(s."enabled" and s."times" <> '[]'::jsonb, false),
        coalesce(s."times", '[]'::jsonb), '[]'::jsonb, coalesce(s."last_slot", ''),
        coalesce(s."updated_by", t."creator_id"), now()
      from "targets" t
      left join "target_reminder_settings" s on s."workspace_id" = t."workspace_id";
    `);
    // The previous release still runs during the migration and must not send as well.
    this.addSql(`update "target_reminder_settings" set "enabled" = false;`);
  }

  override down(): void | Promise<void> {
    // The previous release would queue messages for Lark groups that nothing sends.
    this.addSql(
      `update "integration_subscriptions" set "status" = 'disabled' where "channel" = 'lark';`,
    );
    this.addSql(`
      update "integration_deliveries" set "status" = 'cancelled'
      where "channel" = 'lark' and "status" = 'pending';
    `);
    // The previous release has one schedule per workspace, for every Telegram group: it
    // gets each time at which some target reminded a Telegram group.
    this.addSql(`
      insert into "target_reminder_settings"
        ("workspace_id", "enabled", "timezone", "times", "last_slot", "updated_by", "updated_at")
      select c."workspace_id", true, 'Asia/Ho_Chi_Minh',
        jsonb_agg(distinct slot."time"), max(c."last_slot"), max(c."updated_by"), now()
      from "target_notification_configs" c
      cross join lateral jsonb_array_elements_text(c."times") as slot("time")
      where c."reminders_enabled" and exists (
        select 1 from "integration_subscriptions" g
        where g."channel" = 'telegram' and c."group_ids" @> to_jsonb(g."id"::text)
      )
      group by c."workspace_id"
      on conflict ("workspace_id") do update set
        "enabled" = excluded."enabled",
        "times" = excluded."times",
        "last_slot" = excluded."last_slot",
        "updated_by" = excluded."updated_by",
        "updated_at" = excluded."updated_at";
    `);
    this.addSql(`
      alter table "target_reminder_settings"
        alter column "enabled" drop default,
        alter column "times" drop default,
        alter column "last_slot" drop default;
    `);
    this.addSql(`drop table "target_notification_configs";`);
  }
}
