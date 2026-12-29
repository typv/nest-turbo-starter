import { EntityManager, LockMode } from '@mikro-orm/core';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CostsAccess } from './costs-access';
import { MONTH_PATTERN, SetExchangeRateDto } from './dto/cost.dto';
import { changeRate, type MonthRate } from './exchange-rates';
import { ExchangeRate, Workspace } from '../../data-access';

/** The rates of a workspace, sorted by month. */
export async function loadExchangeRates(
  em: EntityManager,
  workspaceId: string,
): Promise<MonthRate[]> {
  const rows = await em.find(
    ExchangeRate,
    { workspaceId },
    { orderBy: { effectiveMonth: 'asc' }, disableIdentityMap: true },
  );
  return rows.map((row) => ({ month: row.effectiveMonth, rate: Number(row.rate) }));
}

@Injectable()
export class ExchangeRatesService {
  constructor(
    private readonly em: EntityManager,
    private readonly access: CostsAccess,
  ) {}

  setRate(month: string, dto: SetExchangeRateDto, memberId: string) {
    return this.change(dto.workspaceId, month, memberId, (rates) =>
      changeRate(rates, month, dto.rate, dto.scope),
    );
  }

  /** The last rate stays, because prices may follow it. */
  removeRate(month: string, workspaceRef: string, memberId: string) {
    return this.change(workspaceRef, month, memberId, (rates) => {
      const remaining = rates.filter((entry) => entry.month !== month);
      if (remaining.length === rates.length) {
        throw new NotFoundException(`There is no rate set in ${month}`);
      }
      if (remaining.length === 0) {
        throw new BadRequestException('A workspace must keep at least one rate');
      }
      return remaining;
    });
  }

  /** Locks the workspace, so concurrent changes cannot overwrite each other. */
  private async change(
    workspaceRef: string,
    month: string,
    memberId: string,
    apply: (rates: MonthRate[]) => MonthRate[],
  ) {
    if (!MONTH_PATTERN.test(month)) {
      throw new BadRequestException('month must be YYYY-MM');
    }
    const { workspaceId, canManageShared } = await this.access.resolveScope(
      memberId,
      workspaceRef,
    );
    if (!canManageShared) {
      throw new ForbiddenException('Only workspace admins can change exchange rates');
    }
    return this.em.transactional(async (tx) => {
      await tx.findOne(
        Workspace,
        { id: workspaceId },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      const rates = apply(await loadExchangeRates(tx, workspaceId));
      await tx.nativeDelete(ExchangeRate, { workspaceId });
      await tx.insertMany(
        ExchangeRate,
        rates.map((entry) => ({
          workspaceId,
          effectiveMonth: entry.month,
          rate: String(entry.rate),
        })),
      );
      return { rates };
    });
  }
}
