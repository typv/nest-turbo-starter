import { Migration } from '@mikro-orm/migrations';

/** Work that comes back every day, month or year, and the periods in which it was done. */
export class Migration20261231140000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`
      create table "recurring_tasks" (
        "id" varchar(255) not null,
        "workspace_id" varchar(255) not null,
        "name" varchar(120) not null,
        "note" text null,
        "frequency" varchar(10) not null,
        "due_month" smallint null,
        "due_day" smallint null,
        "first_period" varchar(10) not null,
        "group_ids" jsonb not null,
        "reminders_enabled" boolean not null,
        "times" jsonb not null,
        "mention_member_ids" jsonb not null,
        "last_slot" varchar(16) not null,
        "creator_id" varchar(255) not null,
        "created_at" timestamptz not null,
        "updated_at" timestamptz not null,
        primary key ("id")
      );
    `);
    this.addSql(
      `create index "recurring_tasks_workspace_id_index" on "recurring_tasks" ("workspace_id");`,
    );
    this.addSql(`
      create table "recurring_task_completions" (
        "task_id" varchar(255) not null,
        "period" varchar(10) not null,
        "completed_by" varchar(255) not null,
        "completed_at" timestamptz not null,
        primary key ("task_id", "period")
      );
    `);
  }

  override down(): void | Promise<void> {
    // The previous release cannot render these messages.
    this.addSql(`
      update "integration_deliveries" d set "status" = 'cancelled'
      from "integration_events" e
      where e."id" = d."event_id" and e."event_type" = 'recurring.reminder'
        and d."status" = 'pending';
    `);
    this.addSql(`drop table if exists "recurring_task_completions";`);
    this.addSql(`drop table if exists "recurring_tasks";`);
  }
}
