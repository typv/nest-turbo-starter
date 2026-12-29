import { Migration } from '@mikro-orm/migrations';

/** Adds workspace and project costs, with one row per price change. */
export class Migration20261229100000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`
      create table "costs" (
        "id" varchar(255) not null,
        "workspace_id" varchar(255) not null,
        "project_id" varchar(255) null,
        "name" varchar(255) not null,
        "kind" varchar(255) not null,
        "end_month" varchar(7) null,
        "creator_id" varchar(255) not null,
        "created_at" timestamptz not null,
        "updated_at" timestamptz not null,
        primary key ("id")
      );
    `);
    this.addSql(
      `create index "costs_workspace_id_project_id_index" on "costs" ("workspace_id", "project_id");`,
    );
    this.addSql(`
      create table "cost_prices" (
        "cost_id" varchar(255) not null,
        "effective_month" varchar(7) not null,
        "amount" numeric(18,2) not null,
        "currency" varchar(3) not null,
        "exchange_rate" numeric(18,4) not null default 1,
        primary key ("cost_id", "effective_month")
      );
    `);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "cost_prices";`);
    this.addSql(`drop table if exists "costs";`);
  }
}
