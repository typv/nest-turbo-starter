import { ValidationPipe } from '@nestjs/common';
import { CreateBillsDto, UpdateBillDto } from './cost.dto';

/** Same options as the global PayloadValidationPipe, which Jest cannot import. */
const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  transformOptions: { enableImplicitConversion: true },
});

const line = { name: ' VPS ', amount: 200000, currency: 'VND' };
const valid = { workspaceId: 'acme', projectId: 'p1', month: '2026-01' };
const create = (changes: object, request: object = {}) =>
  pipe.transform(
    { ...valid, bills: [{ ...line, ...changes }], ...request },
    { type: 'body', metatype: CreateBillsDto },
  );

describe('CreateBillsDto', () => {
  it('trims the name and keeps the amount', async () => {
    const { bills } = await create({});
    expect(bills[0]).toMatchObject({ name: 'VPS', amount: 200000 });
  });

  it.each(['', ' ', null, true, '200000', -1, 1.234, undefined])(
    'refuses %p as an amount instead of converting it',
    async (amount) => {
      await expect(create({ amount })).rejects.toThrow('Bad Request');
    },
  );

  it('requires a positive exchange rate, or null to follow the workspace, for USD', async () => {
    const usd = (exchangeRate?: unknown) => create({ currency: 'USD', exchangeRate });
    await expect(usd(26000)).resolves.toBeDefined();
    expect((await usd(null)).bills[0].exchangeRate).toBeNull();
    await expect(usd()).rejects.toThrow('Bad Request');
    await expect(usd('')).rejects.toThrow('Bad Request');
    await expect(usd(0)).rejects.toThrow('Bad Request');
  });

  it.each(['2026-13', '2026-1', '2026-01-01', ''])(
    'refuses %p as a month',
    async (month) => {
      await expect(create({}, { month })).rejects.toThrow('Bad Request');
    },
  );
});

describe('UpdateBillDto', () => {
  const update = (changes: object) =>
    pipe.transform(
      { ...line, ...valid, ...changes },
      { type: 'body', metatype: UpdateBillDto },
    );

  it('tells a shared bill apart from a missing project', async () => {
    await expect(update({ projectId: null })).resolves.toMatchObject({ projectId: null });
    await expect(update({ projectId: undefined })).rejects.toThrow('Bad Request');
    await expect(update({ projectId: '' })).rejects.toThrow('Bad Request');
  });
});
