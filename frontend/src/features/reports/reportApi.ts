import { api } from '../../api/client';
import type { ExportRequest, ReportFilters, ReportResponse, ReportType } from './reportTypes';
export const reportApi = {
  get: (reportType: ReportType, filters: ReportFilters, signal?: AbortSignal) => {
    const params = new URLSearchParams(); Object.entries(filters).forEach(([key, value]) => { if (value !== undefined && value !== '') params.set(key, String(value)); });
    return api.get<ReportResponse>(`/api/v1/reports/${reportType.toLowerCase()}?${params.toString()}`, { signal });
  },
  export: (request: ExportRequest) => api.post<{ filename: string; mimeType: string; contentBase64: string }>('/api/v1/reports/export', request),
};
