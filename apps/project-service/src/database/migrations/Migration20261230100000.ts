import { Migration } from '@mikro-orm/migrations';

/**
 * Replaces costs that repeated by themselves with bills recorded per month,
 * each with files as evidence. The old costs are deleted, not converted.
 */
export class Migration20261230100000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`
      create table "cost_bills" (
        "id" varchar(255) not null,
        "workspace_id" varchar(255) not null,
        "project_id" varchar(255) null,
        "month" varchar(7) not null,
        "name" varchar(255) not null,
        "note" text null,
        "amount" numeric(18,2) not null,
        "currency" varchar(3) not null,
        "exchange_rate" numeric(18,4) null,
        "creator_id" varchar(255) not null,
        "created_at" timestamptz not null,
        "updated_at" timestamptz not null,
        primary key ("id")
      );
    `);
    this.addSql(
      `create index "cost_bills_workspace_id_month_index" on "cost_bills" ("workspace_id", "month");`,
    );
    this.addSql(`
      create table "cost_bill_files" (
        "id" varchar(255) not null,
        "bill_id" varchar(255) not null,
        "name" varchar(255) not null,
        "content_type" varchar(255) not null,
        "file_size" int not null,
        "file_key" varchar(255) not null,
        "status" varchar(255) not null default 'pending',
        "uploader_id" varchar(255) not null,
        "created_at" timestamptz not null,
        primary key ("id")
      );
    `);
    this.addSql(
      `create index "cost_bill_files_bill_id_index" on "cost_bill_files" ("bill_id");`,
    );
    this.addSql(`drop table "cost_prices";`);
    this.addSql(`drop table "costs";`);
  }

  /** Brings the old tables back empty. */
  override down(): void | Promise<void> {
    this.addSql(`
      create table "costs" (
        "id" varchar(255) not null,
        "workspace_id" varchar(255) not null,
        "project_id" varchar(255) null,
        "name" varchar(255) not null,
        "kind" varchar(255) not null,
        "billing" varchar(255) not null default 'prepaid',
        "start_day" smallint null,
        "end_month" varchar(7) null,
        "end_day" smallint null,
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
        "exchange_rate" numeric(18,4) null,
        primary key ("cost_id", "effective_month")
      );
    `);
    this.addSql(`drop table "cost_bill_files";`);
    this.addSql(`drop table "cost_bills";`);
  }
}
