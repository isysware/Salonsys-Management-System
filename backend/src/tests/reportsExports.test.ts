import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { renderPdf, renderXlsx } from '../modules/reports/reports.routes.js';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');
const report = {
  reportType: 'COLLECTIONS_ADVANCES_REFUNDS',
  generatedAt: '2026-12-14T12:00:00.000Z',
  generatedBy: 'QA Admin',
  filters: { preset: 'CUSTOM', startDate: '2026-11-01', endDate: '2026-12-31', paymentMethod: 'CHEQUE' },
  summaries: [{ label: 'Cleared Collections', value: 'PKR 5,080.00' }],
  pagination: { total: 1, pageSize: 100 },
  rows: [{ id: 'source-1', reference: 'R-1', moneyIn: 'PKR 5,080.00' }],
};

describe('report export content', () => {
  it('includes metadata, summaries and source rows in genuine XLSX', () => {
    const workbook = XLSX.read(renderXlsx(report), { type: 'buffer' });
    expect(workbook.SheetNames).toEqual(['Metadata', 'Summary', 'Data']);
    expect(JSON.stringify(XLSX.utils.sheet_to_json(workbook.Sheets.Metadata))).toContain('CHEQUE');
    expect(JSON.stringify(XLSX.utils.sheet_to_json(workbook.Sheets.Summary))).toContain('PKR 5,080.00');
    expect(JSON.stringify(XLSX.utils.sheet_to_json(workbook.Sheets.Data))).toContain('source-1');
  });

  it('includes metadata and totals in PDF text', () => {
    const pdf = renderPdf(report).toString('utf8');
    expect(pdf).toContain('Generated at: 2026-12-14T12:00:00.000Z');
    expect(pdf).toContain('Applied filters:');
    expect(pdf).toContain('Cleared Collections: PKR 5,080.00');
    expect(pdf).toContain('reference=R-1');
  });
});
