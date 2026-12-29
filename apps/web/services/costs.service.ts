import { apiClient } from './api-client';

export type CostKind = 'monthly' | 'one_time';
/** `prepaid` counts whole months; `on_demand` counts the days in use. */
export type CostBilling = 'prepaid' | 'on_demand';
export type CostCurrency = 'VND' | 'USD';
/** `month` changes one month only; `onward` lasts until the next price. */
export type CostPriceScope = 'month' | 'onward';

export interface CostAmount {
   amount: number;
   currency: CostCurrency;
   /** VND for one unit: 1 for VND, null to follow the rates of the workspace. */
   exchangeRate: number | null;
}

/** VND for one USD from `month` (YYYY-MM) until the next rate. */
export interface ExchangeRate {
   month: string;
   rate: number;
}

export interface CostPrice extends CostAmount {
   /** YYYY-MM */
   month: string;
}

/** What a cost adds to one month of the report. */
export interface CostMonth {
   month: string;
   vnd: number;
   priceMonth: string;
   /** Day of the payment, when it is known. */
   paidDay: number | null;
   /** Days in use of an on-demand cost. */
   usedDays: number | null;
}

export interface CostItem {
   id: string;
   name: string;
   kind: CostKind;
   /** Null for a cost shared by the whole workspace. */
   project: { id: string; name: string; deleted: boolean } | null;
   billing: CostBilling;
   startMonth: string;
   /** Null when only the month is known. */
   startDay: number | null;
   endMonth: string | null;
   /** Null when the cost runs through the whole last month. */
   endDay: number | null;
   /** Sorted by month. */
   prices: CostPrice[];
   /** Months of the report in which this cost counts. */
   monthly: CostMonth[];
}

export interface CostReport {
   workspaceId: string;
   canManageShared: boolean;
   months: string[];
   /** Sorted by month. */
   rates: ExchangeRate[];
   items: CostItem[];
}

export interface CostReportQuery {
   workspaceId: string;
   from: string;
   to: string;
   projectId?: string;
}

export interface CreateCostPayload extends CostAmount {
   workspaceId: string;
   projectId: string | null;
   name: string;
   kind: CostKind;
   billing: CostBilling;
   month: string;
   startDay: number | null;
   endMonth: string | null;
   endDay: number | null;
}

export type UpdateCostPayload = Partial<
   Omit<CreateCostPayload, keyof CostAmount | 'workspaceId' | 'kind'>
>;

export interface SetCostPricePayload extends CostAmount {
   scope: CostPriceScope;
}

export interface SetExchangeRatePayload {
   workspaceId: string;
   rate: number;
   scope: CostPriceScope;
}

export const costsService = {
   getReport(query: CostReportQuery): Promise<CostReport> {
      return apiClient<CostReport>('/circle/api/costs/report', { params: { ...query } });
   },

   create(payload: CreateCostPayload): Promise<{ id: string }> {
      return apiClient('/circle/api/costs', { method: 'POST', body: JSON.stringify(payload) });
   },

   update(id: string, payload: UpdateCostPayload): Promise<{ id: string }> {
      return apiClient(`/circle/api/costs/${id}`, {
         method: 'PATCH',
         body: JSON.stringify(payload),
      });
   },

   setPrice(id: string, month: string, payload: SetCostPricePayload): Promise<{ id: string }> {
      return apiClient(`/circle/api/costs/${id}/prices/${month}`, {
         method: 'PUT',
         body: JSON.stringify(payload),
      });
   },

   removePrice(id: string, month: string): Promise<{ id: string }> {
      return apiClient(`/circle/api/costs/${id}/prices/${month}`, { method: 'DELETE' });
   },

   setRate(month: string, payload: SetExchangeRatePayload): Promise<{ rates: ExchangeRate[] }> {
      return apiClient(`/circle/api/costs/rates/${month}`, {
         method: 'PUT',
         body: JSON.stringify(payload),
      });
   },

   removeRate(month: string, workspaceId: string): Promise<{ rates: ExchangeRate[] }> {
      return apiClient(`/circle/api/costs/rates/${month}`, {
         method: 'DELETE',
         params: { workspaceId },
      });
   },

   remove(id: string): Promise<{ id: string }> {
      return apiClient(`/circle/api/costs/${id}`, { method: 'DELETE' });
   },
};
