import { apiClient } from './api-client';
import { validateAttachment } from './uploads.service';
import { storeText } from '@/i18n/store-text';

export type CostCurrency = 'VND' | 'USD';
/** `month` changes one month only; `onward` lasts until the next rate. */
export type RateScope = 'month' | 'onward';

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

/** Evidence of a bill, such as an invoice. */
export interface BillFile {
   id: string;
   name: string;
   contentType: string;
   fileSize: number;
}

/** One amount recorded for one month. */
export interface CostBill extends CostAmount {
   id: string;
   /** YYYY-MM */
   month: string;
   /** YYYY-MM-DD in that month; null for a bill recorded by month only. */
   paymentDate: string | null;
   name: string;
   note: string | null;
   /** Null for a bill shared by the whole workspace. */
   project: { id: string; name: string; deleted: boolean } | null;
   vnd: number;
   files: BillFile[];
}

export interface CostReport {
   workspaceId: string;
   canManageShared: boolean;
   months: string[];
   /** Sorted by month. */
   rates: ExchangeRate[];
   /** Sorted by month. */
   items: CostBill[];
}

export interface CostReportQuery {
   workspaceId: string;
   from: string;
   to: string;
   projectId?: string;
}

export interface BillLine extends CostAmount {
   name: string;
   note: string | null;
}

export interface BillPlace {
   projectId: string | null;
   month: string;
   /** Must be in `month`. */
   paymentDate?: string | null;
}

export interface CreateBillsPayload extends BillPlace {
   workspaceId: string;
   bills: BillLine[];
}

export type UpdateBillPayload = BillLine & BillPlace;

export interface SetExchangeRatePayload {
   workspaceId: string;
   rate: number;
   scope: RateScope;
}

const BASE = '/circle/api/costs';
const json = (method: string, body: unknown) => ({ method, body: JSON.stringify(body) });

export const costsService = {
   getReport(query: CostReportQuery): Promise<CostReport> {
      return apiClient<CostReport>(`${BASE}/bills`, { params: { ...query } });
   },

   create(payload: CreateBillsPayload): Promise<{ ids: string[] }> {
      return apiClient(`${BASE}/bills`, json('POST', payload));
   },

   update(id: string, payload: UpdateBillPayload): Promise<{ id: string }> {
      return apiClient(`${BASE}/bills/${id}`, json('PUT', payload));
   },

   remove(id: string): Promise<{ id: string }> {
      return apiClient(`${BASE}/bills/${id}`, { method: 'DELETE' });
   },

   /** Presign, send the bytes straight to storage, then ask the API to verify them. */
   async uploadFile(billId: string, file: File): Promise<BillFile> {
      validateAttachment(file);
      const contentType = file.type || 'application/octet-stream';
      const { id, uploadUrl } = await apiClient<{ id: string; uploadUrl: string }>(
         `${BASE}/bills/${billId}/files`,
         json('POST', { fileName: file.name, contentType, fileSize: file.size })
      );
      const response = await fetch(uploadUrl, {
         method: 'PUT',
         headers: { 'Content-Type': contentType },
         body: file,
      });
      if (!response.ok)
         throw new Error(storeText('fileUploadFailedStatus', { status: response.status }));
      return apiClient<BillFile>(`${BASE}/files/${id}/complete`, { method: 'POST' });
   },

   getDownloadUrl(fileId: string): Promise<{ downloadUrl: string }> {
      return apiClient(`${BASE}/files/${fileId}/download`);
   },

   getPreviewUrl(fileId: string): Promise<{ previewUrl: string }> {
      return apiClient(`${BASE}/files/${fileId}/preview`);
   },

   removeFile(fileId: string): Promise<{ id: string }> {
      return apiClient(`${BASE}/files/${fileId}`, { method: 'DELETE' });
   },

   setRate(month: string, payload: SetExchangeRatePayload): Promise<{ rates: ExchangeRate[] }> {
      return apiClient(`${BASE}/rates/${month}`, json('PUT', payload));
   },

   removeRate(month: string, workspaceId: string): Promise<{ rates: ExchangeRate[] }> {
      return apiClient(`${BASE}/rates/${month}`, { method: 'DELETE', params: { workspaceId } });
   },
};
