import { EntityManager } from '@mikro-orm/core';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { v7 } from 'uuid';
import { CostFilesService } from './cost-files.service';
import { CostsAccess } from './costs-access';
import {
  BillLineDto,
  BillsQueryDto,
  CreateBillsDto,
  UpdateBillDto,
} from './dto/cost.dto';
import { type MonthRate, rateAt, toVnd } from './exchange-rates';
import { loadExchangeRates } from './exchange-rates.service';
import { monthsBetween } from './months';
import { CostBill, Project } from '../../data-access';

const MAX_REPORT_MONTHS = 24;
const MAX_VND = 1_000_000_000_000;

function toRow(line: BillLineDto, rates: MonthRate[]) {
  const exchangeRate = line.currency === 'USD' ? (line.exchangeRate ?? null) : 1;
  if (exchangeRate === null && rates.length === 0) {
    throw new BadRequestException('This workspace has no exchange rate yet');
  }
  const highest = exchangeRate ?? Math.max(...rates.map(({ rate }) => rate));
  if (toVnd(line.amount, highest) > MAX_VND) {
    throw new BadRequestException(`A bill cannot exceed ${MAX_VND} VND`);
  }
  return {
    name: line.name,
    note: line.note || null,
    amount: String(line.amount),
    currency: line.currency,
    exchangeRate: exchangeRate === null ? null : String(exchangeRate),
  };
}

/** A bill counts in the month it was paid. */
function assertPaidInMonth(month: string, paymentDate?: string | null) {
  if (paymentDate && !paymentDate.startsWith(month)) {
    throw new BadRequestException('paymentDate must be in the month of the bill');
  }
}

@Injectable()
export class CostsService {
  constructor(
    private readonly em: EntityManager,
    private readonly access: CostsAccess,
    private readonly files: CostFilesService,
  ) {}

  /** The bills of a period that the member can see, each with its VND amount. */
  async findBills(query: BillsQueryDto, memberId: string) {
    const scope = await this.access.resolveScope(memberId, query.workspaceId);
    if (query.from > query.to) throw new BadRequestException('from cannot be after to');
    const [fromYear, fromIndex] = query.from.split('-').map(Number);
    const [toYear, toIndex] = query.to.split('-').map(Number);
    if ((toYear - fromYear) * 12 + toIndex - fromIndex >= MAX_REPORT_MONTHS) {
      throw new BadRequestException(
        `A report covers at most ${MAX_REPORT_MONTHS} months`,
      );
    }

    const bills = await this.em.find(
      CostBill,
      {
        workspaceId: scope.workspaceId,
        month: { $gte: query.from, $lte: query.to },
        ...(query.projectId
          ? { projectId: query.projectId }
          : scope.canManageShared
            ? {}
            : { projectId: { $ne: null } }),
      },
      { orderBy: { month: 'asc', createdAt: 'asc', id: 'asc' } },
    );
    const [files, projects, rates] = await Promise.all([
      this.files.findByBill(bills.map((bill) => bill.id)),
      this.loadProjects(bills),
      loadExchangeRates(this.em, scope.workspaceId),
    ]);

    return {
      workspaceId: scope.workspaceId,
      canManageShared: scope.canManageShared,
      months: monthsBetween(query.from, query.to),
      rates,
      items: bills.map((bill) => {
        const project = bill.projectId ? projects.get(bill.projectId) : undefined;
        const amount = Number(bill.amount);
        const exchangeRate = bill.exchangeRate == null ? null : Number(bill.exchangeRate);
        return {
          id: bill.id,
          month: bill.month,
          paymentDate: bill.paymentDate ?? null,
          name: bill.name,
          note: bill.note ?? null,
          project: project
            ? { id: project.id, name: project.name, deleted: Boolean(project.deletedAt) }
            : null,
          amount,
          currency: bill.currency,
          exchangeRate,
          vnd: toVnd(amount, exchangeRate ?? rateAt(rates, bill.month) ?? 0),
          files: files.get(bill.id) ?? [],
        };
      }),
    };
  }

  /** Records several bills of one month together: all of them or none. */
  async create(dto: CreateBillsDto, memberId: string) {
    assertPaidInMonth(dto.month, dto.paymentDate);
    const scope = await this.access.resolveScope(memberId, dto.workspaceId);
    await this.access.assertTarget(scope, dto.projectId);
    const rates = await loadExchangeRates(this.em, scope.workspaceId);
    const bills = dto.bills.map(
      (line) =>
        new CostBill({
          ...toRow(line, rates),
          id: v7(),
          workspaceId: scope.workspaceId,
          projectId: dto.projectId,
          month: dto.month,
          paymentDate: dto.paymentDate ?? null,
          creatorId: memberId,
        }),
    );
    this.em.persist(bills);
    await this.em.flush();
    return { ids: bills.map((bill) => bill.id) };
  }

  async update(id: string, dto: UpdateBillDto, memberId: string) {
    assertPaidInMonth(dto.month, dto.paymentDate);
    const bill = await this.getBill(id);
    const scope = await this.access.assertEditable(memberId, bill);
    if (dto.projectId !== (bill.projectId ?? null)) {
      await this.access.assertTarget(scope, dto.projectId);
    }
    const rates = await loadExchangeRates(this.em, scope.workspaceId);
    const keptDate = dto.month === bill.month ? (bill.paymentDate ?? null) : null;
    this.em.assign(bill, {
      ...toRow(dto, rates),
      projectId: dto.projectId,
      month: dto.month,
      paymentDate: dto.paymentDate === undefined ? keptDate : dto.paymentDate,
    });
    await this.em.flush();
    return { id };
  }

  /** Deletes a bill together with its files. */
  async remove(id: string, memberId: string) {
    const bill = await this.getBill(id);
    await this.access.assertEditable(memberId, bill);
    await this.files.removeWithBill(id);
    return { id };
  }

  private async getBill(id: string) {
    const bill = await this.em.findOne(CostBill, { id }, { refresh: true });
    if (!bill) throw new NotFoundException(`Bill ${id} not found`);
    return bill;
  }

  /** Includes deleted projects: money already spent stays in the totals. */
  private async loadProjects(bills: CostBill[]) {
    const ids = [...new Set(bills.flatMap((bill) => bill.projectId ?? []))];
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
