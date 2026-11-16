export type Field = {
  key: string; label: string; type: string; required: boolean;
  options: string[]; reference: string[]; advanced: boolean;
};
export type Definition = { label: string; statuses: string[]; fields: Field[]; party: string[]; default_status: string; singleton: boolean };
export type Catalog = Record<string, Definition>;
export type CRMRecord = {
  id: number; code: string; kind: string; company: string; title: string; status: string;
  owner: string; next_action: string; due_date: string | null; party_id: number | null;
  party_title: string; party_kind: string; data: Record<string, unknown>;
  archived: boolean; version: number; created_at: string; updated_at: string;
};
export type Draft = Pick<CRMRecord, 'title' | 'status' | 'owner' | 'next_action' | 'due_date' | 'party_id' | 'data'> & { version?: number };
export type Lookup = Pick<CRMRecord, 'id' | 'kind' | 'title' | 'status' | 'data'>;
export type Detail = { record: CRMRecord; related: CRMRecord[]; events: { id: number; action: string; detail: string; created_at: string }[] };
export type Summary = {
  counts: { leads: number; deals: number; customers: number; service: number; overdue: number };
  pipeline: Record<string, string>; weighted: Record<string, string>; stages: Record<string, number>;
  owners: Record<string, number>; source_counts: Record<string, number>; service_status: Record<string, number>;
  lost_reasons: Record<string, number>; outcomes: Record<string, number>; followups: CRMRecord[]; recent: CRMRecord[]; as_of: string;
};

// Backend API base URL for CRM
import { API_BASE as BACKEND_BASE } from '../../services/api';
const rawCrmBase = (import.meta as ImportMeta & { env: Record<string, string> }).env.VITE_CRM_API_BASE || `${BACKEND_BASE}/api/crm`;
const base = rawCrmBase.replace(/\/$/, '');
export function apiUrl(path: string, company: string, params: Record<string, string> = {}) {
  return `${base}${path}?${new URLSearchParams({ company, ...params })}`;
}
export async function request<T>(path: string, company: string, options: RequestInit = {}, params: Record<string, string> = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(apiUrl(path, company, params), {
      ...options, headers: { 'Content-Type': 'application/json', ...options.headers },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new Error('Cannot connect to CRM. Check that the backend is running, then retry.');
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail = body.detail;
    throw new Error(typeof detail === 'string' ? detail : Array.isArray(detail) ? detail.map((d: { msg: string }) => d.msg).join('; ') : 'CRM could not complete this request. Please retry.');
  }
  return response.json();
}
export async function downloadCsv(kind: string, company: string, params: Record<string, string>) {
  const response = await fetch(apiUrl(`/export/${kind}`, company, params));
  if (!response.ok) throw new Error('Export failed. Check the backend and retry.');
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = `crm-${kind}.csv`; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
