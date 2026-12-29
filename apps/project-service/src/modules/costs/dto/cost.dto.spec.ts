import { ValidationPipe } from '@nestjs/common';
import { CreateCostDto, UpdateCostDto } from './cost.dto';

/** Same options as the global PayloadValidationPipe, which Jest cannot import. */
const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  transformOptions: { enableImplicitConversion: true },
});

const valid = {
  workspaceId: 'acme',
  name: ' VPS ',
  kind: 'monthly',
  month: '2026-01',
  amount: 200000,
  currency: 'VND',
};
const create = (changes: object) =>
  pipe.transform({ ...valid, ...changes }, { type: 'body', metatype: CreateCostDto });

describe('CreateCostDto', () => {
  it('trims the name and keeps the amount', async () => {
    await expect(create({})).resolves.toMatchObject({ name: 'VPS', amount: 200000 });
  });

  it.each(['', ' ', null, true, '200000', -1, 1.234, undefined])(
    'refuses %p as an amount instead of converting it',
    async (amount) => {
      await expect(create({ amount })).rejects.toThrow('Bad Request');
    },
  );

  it('requires a positive exchange rate for USD only', async () => {
    await expect(create({ currency: 'USD', exchangeRate: 26000 })).resolves.toBeDefined();
    await expect(create({ currency: 'USD' })).rejects.toThrow('Bad Request');
    await expect(create({ currency: 'USD', exchangeRate: null })).resolves.toMatchObject({
      exchangeRate: null,
    });
    await expect(create({ currency: 'USD', exchangeRate: '' })).rejects.toThrow(
      'Bad Request',
    );
    await expect(create({ currency: 'USD', exchangeRate: 0 })).rejects.toThrow(
      'Bad Request',
    );
  });

  it.each(['2026-13', '2026-1', '2026-01-01', ''])(
    'refuses %p as a month',
    async (month) => {
      await expect(create({ month })).rejects.toThrow('Bad Request');
    },
  );
});

describe('CreateCostDto days and billing', () => {
  it('accepts days, no days and either billing', async () => {
    await expect(
      create({ startDay: 31, endDay: null, billing: 'on_demand' }),
    ).resolves.toMatchObject({ startDay: 31, endDay: null, billing: 'on_demand' });
  });

  it.each([0, 32, 1.5, '15', ''])('refuses %p as a day', async (startDay) => {
    await expect(create({ startDay })).rejects.toThrow('Bad Request');
  });

  it.each(['hourly', null])('refuses %p as billing', async (billing) => {
    await expect(create({ billing })).rejects.toThrow('Bad Request');
  });
});

describe('UpdateCostDto', () => {
  it('keeps null apart from a missing value', async () => {
    const dto = await pipe.transform(
      { projectId: null, endMonth: null },
      { type: 'body', metatype: UpdateCostDto },
    );
    expect(dto).toMatchObject({ projectId: null, endMonth: null });
    expect(dto.name).toBeUndefined();
  });
});
