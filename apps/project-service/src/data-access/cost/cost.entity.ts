import { EntityRepositoryType, PrimaryKeyProp } from '@mikro-orm/core';
import { Entity, Index, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import {
  CostBillFileRepository,
  CostBillRepository,
  ExchangeRateRepository,
} from './cost.repository';

export type CostCurrency = 'VND' | 'USD';

/** One billed amount, recorded by hand for one month. Nothing repeats by itself. */
@Entity({ tableName: 'cost_bills', repository: () => CostBillRepository })
@Index({ properties: ['workspaceId', 'month'] })
export class CostBill {
  [EntityRepositoryType]?: CostBillRepository;

  @PrimaryKey({ type: 'string' })
  id: string;

  @Property({ type: 'string' })
  workspaceId: string;

  /** Null for a bill shared by the whole workspace, visible to its managers only. */
  @Property({ type: 'string', nullable: true })
  projectId?: string | null;

  /** YYYY-MM, so months compare as text and never shift with a time zone. */
  @Property({ type: 'string', length: 7 })
  month: string;

  /** YYYY-MM-DD inside `month`; null for bills recorded by month only. */
  @Property({ type: 'string', length: 10, nullable: true })
  paymentDate?: string | null;

  @Property({ type: 'string' })
  name: string;

  @Property({ type: 'text', nullable: true })
  note?: string | null;

  /** PostgreSQL returns numeric columns as text. */
  @Property({ type: 'decimal', precision: 18, scale: 2 })
  amount: string;

  @Property({ type: 'string', length: 3 })
  currency: CostCurrency;

  /** VND for one unit of `currency`; null follows the rates of the workspace. */
  @Property({ type: 'decimal', precision: 18, scale: 4, nullable: true })
  exchangeRate?: string | null;

  @Property({ type: 'string' })
  creatorId: string;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  createdAt: Date = new Date();

  @Property({ type: 'timestamp with time zone', onUpdate: () => new Date() })
  updatedAt: Date = new Date();

  constructor(partial?: Partial<CostBill>) {
    if (partial) {
      Object.assign(this, partial);
    }
  }
}

/**
 * Evidence of a bill, such as an invoice. Kept apart from `file_attachments`,
 * whose files are open to everyone who can see the project, guests included.
 */
@Entity({ tableName: 'cost_bill_files', repository: () => CostBillFileRepository })
@Index({ properties: ['billId'] })
export class CostBillFile {
  [EntityRepositoryType]?: CostBillFileRepository;

  @PrimaryKey({ type: 'string' })
  id: string;

  @Property({ type: 'string' })
  billId: string;

  @Property({ type: 'string' })
  name: string;

  @Property({ type: 'string' })
  contentType: string;

  @Property({ type: 'integer' })
  fileSize: number;

  @Property({ type: 'string' })
  fileKey: string;

  /** Only completed files are shown. */
  @Property({ type: 'string', default: 'pending' })
  status: 'pending' | 'completed' = 'pending';

  @Property({ type: 'string' })
  uploaderId: string;

  @Property({ type: 'timestamp with time zone', onCreate: () => new Date() })
  createdAt: Date = new Date();

  constructor(partial?: Partial<CostBillFile>) {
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
