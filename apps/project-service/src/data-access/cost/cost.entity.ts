import { EntityRepositoryType, PrimaryKeyProp } from '@mikro-orm/core';
import { Entity, Index, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import {
  CostPriceRepository,
  CostRepository,
  ExchangeRateRepository,
} from './cost.repository';

export type CostKind = 'monthly' | 'one_time';
/**
 * How a monthly cost counts in a month that it covers only partly: `prepaid` in
 * full on its payment day, `on_demand` for the days in use only.
 */
export type CostBilling = 'prepaid' | 'on_demand';
export type CostCurrency = 'VND' | 'USD';

@Entity({ tableName: 'costs', repository: () => CostRepository })
@Index({ properties: ['workspaceId', 'projectId'] })
export class Cost {
  [EntityRepositoryType]?: CostRepository;

  @PrimaryKey({ type: 'string' })
  id: string;

  @Property({ type: 'string' })
  workspaceId: string;

  /** Null for a cost shared by the whole workspace, visible to its managers only. */
  @Property({ type: 'string', nullable: true })
  projectId?: string | null;

  @Property({ type: 'string' })
  name: string;

  @Property({ type: 'string' })
  kind: CostKind;

  @Property({ type: 'string', default: 'prepaid' })
  billing: CostBilling = 'prepaid';

  /**
   * Day of the first month on which the cost starts, and on which a prepaid cost
   * is paid every month. Null when only the month is known.
   */
  @Property({ type: 'smallint', nullable: true })
  startDay?: number | null;

  /** Last month (YYYY-MM) of a monthly cost; null while it is still running. */
  @Property({ type: 'string', length: 7, nullable: true })
  endMonth?: string | null;

  /** Last day in use within `endMonth`; null for the whole month. */
  @Property({ type: 'smallint', nullable: true })
  endDay?: number | null;

  @Property({ type: 'string' })
  creatorId: string;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  createdAt: Date = new Date();

  @Property({ type: 'timestamp with time zone', onUpdate: () => new Date() })
  updatedAt: Date = new Date();

  constructor(partial?: Partial<Cost>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}

/** The amount of a cost from one month until its next price. */
@Entity({ tableName: 'cost_prices', repository: () => CostPriceRepository })
export class CostPrice {
  [EntityRepositoryType]?: CostPriceRepository;
  [PrimaryKeyProp]?: ['costId', 'effectiveMonth'];

  @PrimaryKey({ type: 'string' })
  costId: string;

  /** YYYY-MM, so months compare as text and never shift with a time zone. */
  @PrimaryKey({ type: 'string', length: 7 })
  effectiveMonth: string;

  /** PostgreSQL returns numeric columns as text. */
  @Property({ type: 'decimal', precision: 18, scale: 2 })
  amount: string;

  @Property({ type: 'string', length: 3 })
  currency: CostCurrency;

  /** VND for one unit of `currency`; null follows the rates of the workspace. */
  @Property({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  exchangeRate?: string | null;

  constructor(partial?: Partial<CostPrice>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}

/** VND for one USD in a workspace, from one month until the next rate. */
@Entity({ tableName: 'exchange_rates', repository: () => ExchangeRateRepository })
export class ExchangeRate {
  [EntityRepositoryType]?: ExchangeRateRepository;
  [PrimaryKeyProp]?: ['workspaceId', 'effectiveMonth'];

  @PrimaryKey({ type: 'string' })
  workspaceId: string;

  /** YYYY-MM */
  @PrimaryKey({ type: 'string', length: 7 })
  effectiveMonth: string;

  /** PostgreSQL returns numeric columns as text. */
  @Property({ type: 'decimal', precision: 18, scale: 4 })
  rate: string;

  constructor(partial?: Partial<ExchangeRate>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}
