import { Migration } from '@mikro-orm/migrations';

/** Adds the exchange rates of a workspace, which a price may follow. */
export class Migration20261229190000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`
      create table "exchange_rates" (
        "workspace_id" varchar(255) not null,
        "effective_month" varchar(7) not null,
        "rate" numeric(18,4) not null,
        primary key ("workspace_id", "effective_month")
      );
    `);
    this.addSql(`
      alter table "cost_prices"
        alter column "exchange_rate" drop default,
        alter column "exchange_rate" drop not null;
    `);
  }

  /** Prices that follow the workspace keep the rate of the month they start in. */
  override down(): void | Promise<void> {
    this.addSql(`
      update "cost_prices" p set "exchange_rate" = (
        select r."rate" from "exchange_rates" r
        join "costs" c on c."workspace_id" = r."workspace_id"
        where c."id" = p."cost_id"
        order by
          r."effective_month" <= p."effective_month" desc,
          case when r."effective_month" <= p."effective_month" then r."effective_month" end desc,
          r."effective_month"
        limit 1
      ) where p."exchange_rate" is null;
    `);
    this.addSql(`
      alter table "cost_prices"
        alter column "exchange_rate" set default 1,
        alter column "exchange_rate" set not null;
    `);
    this.addSql(`drop table "exchange_rates";`);
  }
}
