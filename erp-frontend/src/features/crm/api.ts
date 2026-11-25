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
import { API_BASE as BACKEND_BASE, backendHeaders, getToken } from '../../services/api';

const getCrmBase = () => {
  const custom = (import.meta as ImportMeta & { env: Record<string, string> }).env.VITE_CRM_API_BASE;
  if (custom) return custom.replace(/\/$/, '');
  return `${BACKEND_BASE}/api/crm`;
};

export function apiUrl(path: string, company: string, params: Record<string, string> = {}) {
  const base = getCrmBase();
  const searchParams = new URLSearchParams({ company, ...params });
  return `${base}${path}?${searchParams.toString()}`;
}

export async function request<T>(path: string, company: string, options: RequestInit = {}, params: Record<string, string> = {}): Promise<T> {
  let response: Response;
  const headers = backendHeaders(options.headers);
  const token = getToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  } else if (!headers.has('Content-Type') && options.method && !['GET', 'HEAD'].includes(options.method.toUpperCase())) {
    headers.set('Content-Type', 'application/json');
  }

  const url = apiUrl(path, company, params);
  try {
    response = await fetch(url, {
      ...options,
      headers,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    console.error('CRM request network failure:', error, url);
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
  const headers = backendHeaders();
  const token = getToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const response = await fetch(apiUrl(`/export/${kind}`, company, params), { headers });
  if (!response.ok) throw new Error('Export failed. Check the backend and retry.');
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = `crm-${kind}.csv`; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
