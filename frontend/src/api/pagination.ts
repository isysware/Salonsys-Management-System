import { api, ApiError } from './client';

export async function fetchAllPages<T>(path: string, params: Record<string, string> = {}): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= 10000; page++) {
    const query = new URLSearchParams({ ...params, page: String(page), pageSize: '100' });
    const result = await api.get<T[] | { items: T[]; pagination?: { page: number; totalPages: number } }>(`${path}?${query}`);
    if (Array.isArray(result)) return result;
    if (!result || !Array.isArray(result.items)) throw new ApiError('Invalid list response.', 502, 'INVALID_RESPONSE');
    items.push(...result.items);
    if (!result.pagination || page >= result.pagination.totalPages) return items;
    if (result.pagination.page !== page || result.items.length === 0) break;
  }
  throw new ApiError('Incomplete paginated response.', 502, 'INCOMPLETE_RESPONSE');
}
