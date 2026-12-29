import { apiClient } from './api-client';

export type CostKind = 'monthly' | 'one_time';
export type CostCurrency = 'VND' | 'USD';
/** `month` changes one month only; `onward` lasts until the next price. */
export type CostPriceScope = 'month' | 'onward';

export interface CostAmount {
   amount: number;
   currency: CostCurrency;
   exchangeRate: number;
}

export interface CostPrice extends CostAmount {
   /** YYYY-MM */
   month: string;
}

export interface CostItem {
   id: string;
   name: string;
   kind: CostKind;
   /** Null for a cost shared by the whole workspace. */
   project: { id: string; name: string; deleted: boolean } | null;
   startMonth: string;
   endMonth: string | null;
   /** Sorted by month. */
   prices: CostPrice[];
   /** Months of the report in which this cost counts. */
   monthly: { month: string; vnd: number; priceMonth: string }[];
}

export interface CostReport {
   workspaceId: string;
   canManageShared: boolean;
   months: string[];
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
   month: string;
   endMonth: string | null;
}

export type UpdateCostPayload = Partial<Pick<CreateCostPayload, 'name' | 'projectId' | 'endMonth'>>;

export interface SetCostPricePayload extends CostAmount {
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

   remove(id: string): Promise<{ id: string }> {
      return apiClient(`/circle/api/costs/${id}`, { method: 'DELETE' });
   },
};
