import { EntityManager, LockMode } from '@mikro-orm/core';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { v7 } from 'uuid';
import {
  type CostAmount,
  type CostPriceValue,
  type CostTimeline,
  dayInMonth,
  daysInMonth,
  lastMonthOfDeletedProject,
  monthlyAmounts,
  monthsBetween,
  moveStart,
  reprice,
  sortPrices,
  toVnd,
} from './cost-timeline';
import { CostsAccess, type CostScope } from './costs-access';
import {
  CostAmountDto,
  CostReportQueryDto,
  CreateCostDto,
  MONTH_PATTERN,
  SetCostPriceDto,
  UpdateCostDto,
} from './dto/cost.dto';
import type { MonthRate } from './exchange-rates';
import { loadExchangeRates } from './exchange-rates.service';
import { Cost, CostPrice, Project } from '../../data-access';

const MAX_REPORT_MONTHS = 24;
const MAX_VND = 1_000_000_000_000;

function toPriceValue(price: CostPrice): CostPriceValue {
  return {
    month: price.effectiveMonth,
    amount: Number(price.amount),
    currency: price.currency,
    exchangeRate: price.exchangeRate == null ? null : Number(price.exchangeRate),
  };
}

function toAmount(dto: CostAmountDto, rates: MonthRate[]): CostAmount {
  const value = {
    amount: dto.amount,
    currency: dto.currency,
    exchangeRate: dto.currency === 'USD' ? (dto.exchangeRate ?? null) : 1,
  };
  if (value.exchangeRate === null && rates.length === 0) {
    throw new BadRequestException('This workspace has no exchange rate yet');
  }
  const highest = value.exchangeRate ?? Math.max(...rates.map(({ rate }) => rate));
  if (toVnd(value.amount, highest) > MAX_VND) {
    throw new BadRequestException(`A cost cannot exceed ${MAX_VND} VND`);
  }
  return value;
}

function assertMonth(month: string) {
  if (!MONTH_PATTERN.test(month)) throw new BadRequestException('month must be YYYY-MM');
}

function assertDay(name: string, month: string, day: number | null) {
  if (day !== null && day > daysInMonth(month)) {
    throw new BadRequestException(`${name} is not a day of ${month}`);
  }
}

/** The billing and the end must suit both the kind of cost and its start. */
function assertTerms(
  cost: Pick<Cost, 'kind' | 'billing' | 'startDay' | 'endMonth' | 'endDay'>,
  startMonth: string,
) {
  if (cost.kind !== 'monthly' && cost.billing !== 'prepaid') {
    throw new BadRequestException('Only monthly costs can be on demand');
  }
  if (!cost.endMonth) return;
  if (cost.kind !== 'monthly') {
    throw new BadRequestException('Only monthly costs have an end month');
  }
  if (cost.endMonth < startMonth) {
    throw new BadRequestException(`endMonth cannot be before ${startMonth}`);
  }
  const startDay = dayInMonth(cost.startDay ?? 1, startMonth);
  if (cost.endMonth === startMonth && cost.endDay && cost.endDay < startDay) {
    throw new BadRequestException(`The cost cannot end before day ${startDay}`);
  }
}

function toTimeline(cost: Cost, prices: CostPriceValue[]): CostTimeline {
  return {
    kind: cost.kind,
    billing: cost.billing,
    prices,
    startDay: cost.startDay ?? null,
    endMonth: cost.endMonth ?? null,
    endDay: cost.endDay ?? null,
  };
}

@Injectable()
export class CostsService {
  constructor(
    private readonly em: EntityManager,
    private readonly access: CostsAccess,
  ) {}

  /** Every cost the member can see, with its VND amount in each month of the range. */
  async report(query: CostReportQueryDto, memberId: string) {
    const scope = await this.access.resolveScope(memberId, query.workspaceId);
    if (query.from > query.to) throw new BadRequestException('from cannot be after to');
    const [fromYear, fromIndex] = query.from.split('-').map(Number);
    const [toYear, toIndex] = query.to.split('-').map(Number);
    if ((toYear - fromYear) * 12 + toIndex - fromIndex >= MAX_REPORT_MONTHS) {
      throw new BadRequestException(
        `A report covers at most ${MAX_REPORT_MONTHS} months`,
      );
    }
    const months = monthsBetween(query.from, query.to);

    const costs = await this.em.find(
      Cost,
      {
        workspaceId: scope.workspaceId,
        ...(query.projectId
          ? { projectId: query.projectId }
          : scope.canManageShared
            ? {}
            : { projectId: { $ne: null } }),
      },
      { orderBy: { createdAt: 'asc', id: 'asc' } },
    );
    const [pricesByCost, projects, rates] = await Promise.all([
      this.loadPrices(costs),
      this.loadProjects(costs),
      loadExchangeRates(this.em, scope.workspaceId),
    ]);

    return {
      workspaceId: scope.workspaceId,
      canManageShared: scope.canManageShared,
      months,
      rates,
      items: costs.map((cost) => {
        const project = cost.projectId ? projects.get(cost.projectId) : undefined;
        const prices = pricesByCost.get(cost.id) ?? [];
        const timeline = toTimeline(cost, prices);
        const cutoff = project?.deletedAt
          ? lastMonthOfDeletedProject(project.deletedAt)
          : null;
        return {
          id: cost.id,
          name: cost.name,
          kind: cost.kind,
          project: project
            ? { id: project.id, name: project.name, deleted: Boolean(project.deletedAt) }
            : null,
          billing: cost.billing,
          startMonth: prices[0]?.month ?? null,
          startDay: timeline.startDay,
          endMonth: timeline.endMonth,
          endDay: timeline.endDay,
          prices,
          monthly: monthlyAmounts(timeline, months, cutoff, rates),
        };
      }),
    };
  }

  async create(dto: CreateCostDto, memberId: string) {
    const scope = await this.access.resolveScope(memberId, dto.workspaceId);
    const projectId = dto.projectId ?? null;
    await this.access.assertTarget(scope, projectId);
    const rates = await loadExchangeRates(this.em, scope.workspaceId);
    const price = { ...toAmount(dto, rates), month: dto.month };
    const cost = new Cost({
      id: v7(),
      workspaceId: scope.workspaceId,
      projectId,
      name: dto.name,
      kind: dto.kind,
      billing: dto.billing ?? 'prepaid',
      startDay: dto.startDay ?? null,
      endMonth: dto.endMonth ?? null,
      endDay: dto.endMonth ? (dto.endDay ?? null) : null,
      creatorId: memberId,
    });
    assertDay('startDay', dto.month, cost.startDay ?? null);
    if (cost.endMonth) assertDay('endDay', cost.endMonth, cost.endDay ?? null);
    assertTerms(cost, dto.month);

    await this.em.transactional(async (tx) => {
      tx.persist(cost);
      await tx.flush();
      await this.savePrices(tx, cost.id, [price]);
    });
    return { id: cost.id };
  }

  update(id: string, dto: UpdateCostDto, memberId: string) {
    return this.change(id, memberId, async (tx, cost, prices, scope) => {
      if (dto.projectId !== undefined && dto.projectId !== cost.projectId) {
        await this.access.assertTarget(scope, dto.projectId);
        cost.projectId = dto.projectId;
      }
      if (dto.name !== undefined) cost.name = dto.name;
      if (dto.billing !== undefined) cost.billing = dto.billing;

      const startMonth = dto.month ?? prices[0].month;
      if (dto.startDay !== undefined) {
        assertDay('startDay', startMonth, dto.startDay);
        cost.startDay = dto.startDay;
      }
      if (dto.endMonth !== undefined) {
        cost.endMonth = dto.endMonth;
        cost.endDay = dto.endMonth ? (dto.endDay ?? null) : null;
        if (cost.endMonth) assertDay('endDay', cost.endMonth, cost.endDay);
      }
      assertTerms(cost, startMonth);
      if (startMonth !== prices[0].month) {
        await this.savePrices(tx, id, moveStart(prices, startMonth));
      }
    });
  }

  setPrice(id: string, month: string, dto: SetCostPriceDto, memberId: string) {
    assertMonth(month);
    return this.change(id, memberId, async (tx, cost, prices) => {
      const amount = toAmount(dto, await loadExchangeRates(tx, cost.workspaceId));
      const timeline = toTimeline(cost, prices);
      await this.savePrices(tx, id, reprice(timeline, month, amount, dto.scope));
    });
  }

  removePrice(id: string, month: string, memberId: string) {
    assertMonth(month);
    return this.change(id, memberId, async (tx, cost, prices) => {
      const remaining = prices.filter((price) => price.month !== month);
      if (remaining.length === prices.length) {
        throw new NotFoundException(`This cost has no price set in ${month}`);
      }
      if (remaining.length === 0) {
        throw new BadRequestException('A cost must keep at least one price');
      }
      assertTerms(cost, remaining[0].month);
      await this.savePrices(tx, id, remaining);
    });
  }

  remove(id: string, memberId: string) {
    return this.change(id, memberId, async (tx, cost) => {
      await tx.nativeDelete(CostPrice, { costId: id });
      tx.remove(cost);
    });
  }

  /** Locks the cost, so concurrent price changes cannot overwrite each other. */
  private change(
    id: string,
    memberId: string,
    apply: (
      tx: EntityManager,
      cost: Cost,
      prices: CostPriceValue[],
      scope: CostScope,
    ) => Promise<void>,
  ) {
    return this.em.transactional(async (tx) => {
      const cost = await tx.findOne(
        Cost,
        { id },
        { lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true },
      );
      if (!cost) throw new NotFoundException(`Cost ${id} not found`);
      const scope = await this.access.assertEditable(memberId, cost);
      const prices = (await this.loadPrices([cost], tx)).get(id) ?? [];
      await apply(tx, cost, prices, scope);
      return { id };
    });
  }

  private async savePrices(tx: EntityManager, costId: string, prices: CostPriceValue[]) {
    await tx.nativeDelete(CostPrice, { costId });
    await tx.insertMany(
      CostPrice,
      prices.map((price) => ({
        costId,
        effectiveMonth: price.month,
        amount: String(price.amount),
        currency: price.currency,
        exchangeRate: price.exchangeRate === null ? null : String(price.exchangeRate),
      })),
    );
  }

  private async loadPrices(costs: Cost[], em: EntityManager = this.em) {
    const rows = costs.length
      ? await em.find(
          CostPrice,
          { costId: { $in: costs.map((cost) => cost.id) } },
          { disableIdentityMap: true },
        )
      : [];
    const byCost = Map.groupBy(rows, (row) => row.costId);
    return new Map(
      [...byCost].map(([costId, group]) => [costId, sortPrices(group.map(toPriceValue))]),
    );
  }

  /** Includes deleted projects: money already spent stays in the totals. */
  private async loadProjects(costs: Cost[]) {
    const ids = [...new Set(costs.flatMap((cost) => cost.projectId ?? []))];
    const projects = ids.length
      ? await this.em.find(
          Project,
          { id: { $in: ids } },
          { filters: { softDelete: false } },
        )
      : [];
    return new Map(projects.map((project) => [project.id, project]));
  }
}
