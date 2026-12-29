import { Migration } from '@mikro-orm/migrations';

/** Adds the billing mode and the start and end days of a cost. */
export class Migration20261229185000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`
      alter table "costs"
        add column "billing" varchar(255) not null default 'prepaid',
        add column "start_day" smallint null,
        add column "end_day" smallint null;
    `);
  }

  override down(): void | Promise<void> {
    this.addSql(`
      alter table "costs"
        drop column "billing",
        drop column "start_day",
        drop column "end_day";
    `);
  }
}
