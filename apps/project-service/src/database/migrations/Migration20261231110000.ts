import { Migration } from '@mikro-orm/migrations';

/** The day a bill was paid. Bills recorded before only know their month. */
export class Migration20261231110000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`alter table "cost_bills" add column "payment_date" varchar(10) null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "cost_bills" drop column "payment_date";`);
  }
}
