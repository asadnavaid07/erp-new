import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Archive, CalendarDays, Check, ChevronRight, Download, Edit3, Filter, List, Plus, RefreshCw, Search, Target, Users, X } from 'lucide-react';
import { downloadCsv, request, type Catalog, type CRMRecord, type Definition, type Detail, type Draft, type Field, type Lookup, type Summary } from './api';
import { crmGroups, crmNavigation, crmSection, legacyReports } from './navigation';
import './crm.css';

type Props = { path: string; company: string; globalQuery: string; onNavigate: (path: string) => void; notify: (message: string) => void };
type Context = { company: string; catalog: Catalog; lookups: Lookup[]; onNavigate: Props['onNavigate']; notify: Props['notify']; onChange: () => void };
const WORK = ['lead', 'opportunity', 'activity', 'service-request', 'appointment', 'warranty-claim'];
const SYSTEM_STATUSES = ['Opportunity', 'Quotation', 'Converted', 'Lost Quotation'];
const CLOSED = ['Completed', 'Cancelled', 'Closed', 'Resolved', 'Lost', 'Converted', 'Do Not Contact', 'Disabled', 'Inactive', 'Expired'];
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function dateLabel(value: string | null, time = false) {
  if (!value) return '—';
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : /[Z+]|-\d\d:\d\d$/.test(value.slice(10)) ? value : `${value}Z`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(undefined, time ? { dateStyle: 'medium', timeStyle: 'short' } : { dateStyle: 'medium' }).format(date);
}
function money(value: unknown, currency: unknown = 'PKR') {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: String(currency), maximumFractionDigits: 2 }).format(Number(value || 0));
}
function recordPath(record: Pick<CRMRecord, 'kind' | 'id'>) { return `/crm/${record.kind}/${record.id}`; }
function statusLabel(record: CRMRecord) { return record.kind === 'opportunity' && record.status === 'Closed' && record.data.outcome === 'Won' ? 'Closed · Won' : record.status; }
function pipelineStage(record: CRMRecord) { return record.status === 'Closed' && record.data.outcome === 'Won' ? 'Won' : CLOSED.includes(record.status) ? record.status : String(record.data.sales_stage || 'Not set'); }
function text(value: unknown): string { return value == null || value === '' ? '—' : typeof value === 'boolean' ? value ? 'Yes' : 'No' : Array.isArray(value) ? value.map(v => typeof v === 'object' ? `${v.item} · ${v.scheduled_date}` : String(v)).join('; ') : String(value); }
function Status({ value }: { value: string }) {
  const tone = ['Resolved', 'Completed', 'Active', 'Submitted', 'Qualified', 'Closed · Won'].includes(value) ? 'good' : ['Lost', 'Cancelled', 'Do Not Contact', 'Disabled'].includes(value) ? 'bad' : 'neutral';
  return <span className={`crm-status ${tone}`}><i />{value}</span>;
}
function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="crm-error" role="alert"><span>{message}</span>{retry && <button className="button secondary" onClick={retry}><RefreshCw size={14} /> Retry</button>}</div>;
}
function Empty({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return <div className="crm-empty"><span className="emptyIcon"><Users size={22} /></span><h3>{title}</h3><p>{description}</p>{action}</div>;
}
function useDebounced(value: string) {
  const [result, setResult] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setResult(value), 250); return () => clearTimeout(timer); }, [value]);
  return result;
}

export default function CRMWorkspace({ path, company, globalQuery, onNavigate, notify }: Props) {
  const [catalog, setCatalog] = useState<Catalog>({});
  const [lookups, setLookups] = useState<Lookup[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadedCompany, setLoadedCompany] = useState('');
  const segment = path.split('/')[2] || 'dashboard';
  const id = path.split('/')[3];
  const section = crmSection(segment);
  const refresh = () => setRevision(value => value + 1);
  useEffect(() => { document.querySelector('.pageScroll')?.scrollTo(0, 0); window.scrollTo(0, 0); }, [path]);
  useEffect(() => {
    const abort = new AbortController();
    setLoading(true); setError('');
    Promise.all([
      request<Catalog>('/catalog', company, { signal: abort.signal }),
      request<Lookup[]>('/lookups', company, { signal: abort.signal }),
      request<Summary>('/summary', company, { signal: abort.signal }, { today: today() }),
    ]).then(([definitions, references, overview]) => {
      setCatalog(definitions); setLookups(references); setSummary(overview); setLoadedCompany(company);
    }).catch(e => { if (!abort.signal.aborted) setError(e.message); }).finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [company, revision]);
  const ctx: Context = { company, catalog, lookups, onNavigate, notify, onChange: refresh };
  const title = id ? catalog[segment]?.label || section : ['dashboard', 'home', 'overview'].includes(segment) ? 'CRM overview' : legacyReports[segment] || (segment === 'sales-funnel' ? 'Sales pipeline' : crmNavigation.find(n => n.path === path)?.label) || catalog[segment]?.label || section;
  return <div className="crm-workspace">
    <div className="pageHead"><div><div className="eyebrow">CRM <span>·</span> {section}</div><h1>{title}</h1><p>Manage enquiries, customer relationships and service work.</p></div><div className="headActions"><span className="crm-save-state"><i className={error ? 'offline' : ''} />{loading ? 'Loading CRM…' : error ? 'Connection needs attention' : 'CRM connected'}</span><button className="button secondary" onClick={refresh} disabled={loading} aria-label="Refresh CRM"><RefreshCw size={15} />Refresh</button></div></div>
    {error && <ErrorBox message={error} retry={refresh} />}
    {loadedCompany !== company ? !error && <div className="card crm-loading" role="status">Loading your CRM workspace…</div> : <>
      {['Customers', 'Activities', 'Service'].includes(section) && <nav className="crm-section-tabs" aria-label={`${section} sections`}>
        {(section === 'Customers' ? ['customer', 'contact', 'prospect', 'contract'] : section === 'Activities' ? ['activity', 'appointment', 'communication'] : ['service-request', 'maintenance-schedule', 'maintenance-visit', 'warranty-claim']).map(kind => <button key={kind} className={segment === kind ? 'active' : ''} onClick={() => onNavigate(`/crm/${kind}`)}>{catalog[kind]?.label}</button>)}
      </nav>}
      {['dashboard', 'home', 'overview'].includes(segment) && summary ? <Overview summary={summary} ctx={ctx} /> : segment === 'reports' || legacyReports[segment] ? <Reports summary={summary} selected={segment} ctx={ctx} /> : ['more', 'all-workspace-links'].includes(segment) ? <More ctx={ctx} /> : segment === 'sales-funnel' ? <Records key={`${company}:opportunity`} kind="opportunity" ctx={ctx} globalQuery={globalQuery} revision={revision} initialBoard /> : catalog[segment] ? id ? <RecordDetail key={`${company}:${id}`} id={id} ctx={ctx} revision={revision} /> : <Records key={`${company}:${segment}`} kind={segment} ctx={ctx} globalQuery={globalQuery} revision={revision} /> : <Empty title="CRM page not found" description="Choose a CRM section from the sidebar." action={<button className="button secondary" onClick={() => onNavigate('/crm/dashboard')}>CRM overview</button>} />}
    </>}
  </div>;
}

function Overview({ summary, ctx }: { summary: Summary; ctx: Context }) {
  const metrics = [
    ['Active leads', summary.counts.leads, 'lead'], ['Open deals', summary.counts.deals, 'opportunity'],
    ['Active customers', summary.counts.customers, 'customer'], ['Open service requests', summary.counts.service, 'service-request'],
  ] as const;
  return <div className="crm-stack">
    <div className="moduleKpis">{metrics.map(([label, count, kind]) => <button className="card moduleKpi crm-metric" key={kind} onClick={() => ctx.onNavigate(`/crm/${kind}`)}><span>{label}<ArrowRight size={14} /></span><strong>{count}</strong><small>View records</small></button>)}</div>
    <section className="card crm-panel"><div className="cardHead"><div><h2>What needs attention</h2><p>{summary.counts.overdue ? `${summary.counts.overdue} overdue item${summary.counts.overdue === 1 ? '' : 's'} · follow-ups due today and earlier` : 'Follow-ups due today and earlier'}</p></div><button className="button primary" onClick={() => ctx.onNavigate('/crm/activity?new=1')}><Plus size={15} />Add activity</button></div>
      {summary.followups.length ? <RecordRows rows={summary.followups} ctx={ctx} /> : <Empty title="No follow-ups due" description="Add a next action and due date to a lead, deal or service request to see it here." />}
    </section>
    <div className="crm-two-columns"><section className="card crm-panel"><div className="cardHead"><div><h2>Opportunity pipeline</h2><p>Expected value, kept separate by currency</p></div><Target size={18} /></div>{Object.entries(summary.pipeline).length ? <><div className="crm-pipeline-totals">{Object.entries(summary.pipeline).map(([currency, amount]) => <div key={currency}><small>{currency} pipeline</small><strong>{money(amount, currency)}</strong><span>Weighted: {money(summary.weighted[currency], currency)}</span></div>)}</div><Breakdown values={summary.stages} /></> : <Empty title="Your pipeline starts here" description="Qualify a lead and create a deal, or add a deal for an existing customer." action={<button className="button secondary" onClick={() => ctx.onNavigate('/crm/lead')}>Open leads <ArrowRight size={14} /></button>} />}</section>
      <section className="card crm-panel"><div className="cardHead"><div><h2>Recent records</h2><p>Latest saved changes in {ctx.company}</p></div></div>{summary.recent.length ? <RecordRows rows={summary.recent} ctx={ctx} compact /> : <Empty title="No CRM records yet" description="Start by adding your first enquiry." action={<button className="button primary" onClick={() => ctx.onNavigate('/crm/lead?new=1')}><Plus size={15} />Add lead</button>} />}</section></div>
    <div className="crm-journey card"><strong>Sales</strong><span>Enquiry</span><ChevronRight size={14} /><span>Qualification</span><ChevronRight size={14} /><span>Opportunity</span><ChevronRight size={14} /><span>Proposal & negotiation</span><ChevronRight size={14} /><span>Outcome</span><button className="textButton" onClick={() => ctx.onNavigate('/crm/opportunity')}>Open deals <ArrowRight size={14} /></button></div>
  </div>;
}

function RecordRows({ rows, ctx, compact = false }: { rows: CRMRecord[]; ctx: Context; compact?: boolean }) {
  return <div className="crm-record-rows">{rows.map(row => <button className="crm-record-row" key={row.id} onClick={() => ctx.onNavigate(recordPath(row))}><span className="crm-row-icon"><CalendarDays size={16} /></span><span className="crm-row-main"><b>{row.title}</b><small>{compact ? ctx.catalog[row.kind]?.label : row.next_action || ctx.catalog[row.kind]?.label}{row.owner ? ` · ${row.owner}` : ''}</small></span>{!compact && <span className={row.due_date && row.due_date < today() ? 'crm-overdue' : 'crm-muted'}>{dateLabel(row.due_date)}</span>}<Status value={statusLabel(row)} /><ChevronRight size={15} /></button>)}</div>;
}

function Records({ kind, ctx, globalQuery, revision, initialBoard = false }: { kind: string; ctx: Context; globalQuery: string; revision: number; initialBoard?: boolean }) {
  const spec = ctx.catalog[kind];
  const [rows, setRows] = useState<CRMRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(0);
  const [board, setBoard] = useState(initialBoard);
  const [showForm, setShowForm] = useState(location.search.includes('new=1'));
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [fetchToken, setFetchToken] = useState(0);
  const query = useDebounced([globalQuery, search].filter(Boolean).join(' '));
  const params = { search: query, status, archived: String(archived) };
  useEffect(() => setPage(0), [query, status, archived, board]);
  useEffect(() => {
    const abort = new AbortController(); setBusy(true); setError('');
    request<{ items: CRMRecord[]; total: number }>(`/records/${kind}`, ctx.company, { signal: abort.signal }, { ...params, offset: String(page * (board ? 100 : 25)), limit: board ? '100' : '25' })
      .then(data => { setRows(data.items); setTotal(data.total); })
      .catch(e => { if (!abort.signal.aborted) setError(e.message); })
      .finally(() => { if (!abort.signal.aborted) setBusy(false); });
    return () => abort.abort();
  }, [ctx.company, kind, query, status, archived, page, revision, fetchToken, board]);
  const saved = (row: CRMRecord) => { setShowForm(false); ctx.onChange(); ctx.notify(`${spec.label} saved`); ctx.onNavigate(recordPath(row)); };
  const exportData = async () => { try { await downloadCsv(kind, ctx.company, params); ctx.notify('CRM export downloaded'); } catch (e) { setError((e as Error).message); } };
  const isMessagePlan = ['email-campaign', 'sms-center', 'sms-log', 'sms-settings', 'communication'].includes(kind);
  return <div className="crm-stack">
    {kind === 'opportunity' && <div className="crm-guidance"><Target size={17} /><span>Track sales stages separately from document status. Quotations and confirmed sales orders remain in Selling.</span></div>}
    {isMessagePlan && <div className="crm-guidance"><span>These records save {kind === 'sms-log' ? 'externally sent message details' : 'plans, drafts and communication history'}. Email and SMS delivery is not connected.</span></div>}
    {kind === 'service-request' && <div className="crm-guidance"><span>Customer requests use the ERP Issue status vocabulary. These CRM records are stored here; the existing Support workspace is unchanged.</span></div>}
    <section className="card crm-panel"><div className="cardHead"><div><h2>{spec.label}{spec.singleton ? '' : ' records'}</h2><p>{total} {archived ? 'archived' : 'saved'} record{total === 1 ? '' : 's'} · {ctx.company}</p></div><div className="crm-actions"><button className="button secondary" onClick={exportData}><Download size={15} />Export</button>{(!spec.singleton || !total || archived) && !archived && <button className="button primary" onClick={() => setShowForm(true)}><Plus size={15} />New {spec.label.toLowerCase()}</button>}</div></div>
      <div className="crm-list-tools"><label className="crm-search"><Search size={16} /><input aria-label={`Search ${spec.label.toLowerCase()} records`} placeholder="Search names, email or details…" value={search} onChange={e => setSearch(e.target.value)} /></label><label className="crm-filter"><Filter size={14} /><select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{spec.statuses.map(s => <option key={s}>{s}</option>)}</select></label><label className="crm-check"><input type="checkbox" checked={archived} onChange={e => setArchived(e.target.checked)} />Archived</label>{kind === 'opportunity' && <div className="crm-view-toggle"><button className={!board ? 'active' : ''} onClick={() => setBoard(false)}><List size={14} />List</button><button className={board ? 'active' : ''} onClick={() => setBoard(true)}><Target size={14} />Pipeline</button></div>}</div>
      {error && <ErrorBox message={error} retry={() => setFetchToken(v => v + 1)} />}
      {busy ? <div className="crm-loading" role="status">Loading records…</div> : !error && (!rows.length ? <Empty title={query || status ? 'No matching records' : archived ? 'No archived records' : `No ${spec.label.toLowerCase()} records yet`} description={query || status ? 'Try another search or status.' : 'Add your first record to begin. Saved records remain available after restarting the app.'} /> : board ? <Pipeline rows={rows} ctx={ctx} /> : <div className="tableScroll"><table className="crm-table"><thead><tr><th>Name / record</th><th>Status</th><th>{kind === 'opportunity' ? 'Expected value' : 'Related record'}</th><th>Owner</th><th>Next action / due</th><th>Updated</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td><button className="crm-record-link" onClick={() => ctx.onNavigate(recordPath(row))}>{row.title}</button><small>{row.code}</small></td><td><Status value={statusLabel(row)} />{row.data.qualification_status ? <small>{text(row.data.qualification_status)}</small> : null}</td><td>{kind === 'opportunity' ? <><b>{money(row.data.amount, row.data.currency)}</b><small>{text(row.data.sales_stage)}</small></> : row.party_title || '—'}</td><td>{row.owner || 'Unassigned'}</td><td><span>{row.next_action || '—'}</span><small className={row.due_date && row.due_date < today() && !CLOSED.includes(row.status) ? 'crm-overdue' : ''}>{dateLabel(row.due_date)}</small></td><td>{dateLabel(row.updated_at)}</td></tr>)}</tbody></table></div>)}
      <div className="crm-pagination"><span>{total ? `${page * (board ? 100 : 25) + 1}–${Math.min((page + 1) * (board ? 100 : 25), total)} of ${total}` : '0 records'}{board && total > 100 ? ' · pipeline shows this page of deals' : ''}</span><div><button className="button secondary" disabled={busy || page === 0} onClick={() => setPage(v => v - 1)}>Previous</button><span>Page {page + 1}</span><button className="button secondary" disabled={busy || (page + 1) * (board ? 100 : 25) >= total} onClick={() => setPage(v => v + 1)}>Next</button></div></div>
    </section>
    {showForm && <RecordForm kind={kind} ctx={ctx} onClose={() => setShowForm(false)} onSaved={saved} />}
  </div>;
}

function Pipeline({ rows, ctx }: { rows: CRMRecord[]; ctx: Context }) {
  const groups = [...new Set(['Qualification', 'Proposal', 'Negotiation', ...ctx.lookups.filter(r => r.kind === 'sales-stage' && r.status === 'Active').map(r => r.title), ...rows.map(pipelineStage)])];
  return <div className="crm-pipeline">{groups.map(stage => {
    const items = rows.filter(r => pipelineStage(r) === stage);
    return <section className="crm-pipeline-column" key={stage}><header><b>{stage}</b><span>{items.length}</span></header>{items.length ? items.map(row => <button className="crm-deal-card" key={row.id} onClick={() => ctx.onNavigate(recordPath(row))}><strong>{row.title}</strong><span>{money(row.data.amount, row.data.currency)}</span><small>{row.party_title}</small><small>{row.owner || 'Unassigned'} · {String(row.data.probability || 0)}%</small><Status value={statusLabel(row)} /></button>) : <p>No deals in this stage</p>}</section>;
  })}</div>;
}

function RecordDetail({ id, ctx, revision }: { id: string; ctx: Context; revision: number }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<{ kind: string; edit?: CRMRecord; party?: number } | null>(null);
  const [tab, setTab] = useState('Details');
  const [confirm, setConfirm] = useState(false);
  const [token, setToken] = useState(0);
  useEffect(() => {
    const abort = new AbortController(); setLoading(true); setError('');
    request<Detail>(`/record/${id}`, ctx.company, { signal: abort.signal }).then(setDetail).catch(e => { if (!abort.signal.aborted) setError(e.message); }).finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [id, ctx.company, revision, token]);
  const runAction = async (action: string) => {
    if (!detail) return;
    setBusy(true); setError('');
    try {
      const row = await request<CRMRecord>(`/record/${id}/${action}`, ctx.company, { method: 'POST', body: JSON.stringify({ version: detail.record.version }) });
      setConfirm(false); ctx.onChange(); ctx.notify(action === 'archive' ? row.archived ? 'Record archived; history retained' : 'Record restored' : `${ctx.catalog[row.kind].label} created`);
      if (action !== 'archive') ctx.onNavigate(recordPath(row));
      else setToken(v => v + 1);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  if (!detail) return error ? <ErrorBox message={error} retry={() => setToken(v => v + 1)} /> : <div className="card crm-loading" role="status">Loading record…</div>;
  const row = detail.record;
  const spec = ctx.catalog[row.kind];
  const submitted = ['maintenance-schedule', 'maintenance-visit'].includes(row.kind) && row.status !== 'Draft';
  return <div className="crm-stack">
    <button className="textButton crm-back" onClick={() => ctx.onNavigate(`/crm/${row.kind}`)}><ArrowLeft size={15} />Back to {spec.label.toLowerCase()} records</button>
    {error && <ErrorBox message={error} retry={() => setToken(v => v + 1)} />}
    <section className="card crm-panel"><div className="cardHead"><div><small className="crm-muted">{row.code}</small><h2 className="crm-detail-title">{row.title}</h2><div className="crm-detail-meta"><Status value={statusLabel(row)} />{row.archived && <span className="crm-overdue">Archived</span>}<span>Updated {dateLabel(row.updated_at, true)}</span></div></div><div className="crm-actions">{!row.archived && !submitted && <button className="button primary" disabled={busy || loading} onClick={() => setForm({ kind: row.kind, edit: row })}><Edit3 size={14} />Edit record</button>}{!row.archived && submitted && row.status === 'Submitted' && <button className="button secondary" onClick={() => setForm({ kind: row.kind, edit: row })}>Cancel document</button>}<button className="button secondary" disabled={busy || loading} onClick={() => setConfirm(true)}><Archive size={14} />{row.archived ? 'Restore' : 'Archive'}</button></div></div>
      {!row.archived && <div className="crm-record-actions">
        {row.kind === 'opportunity' && !CLOSED.includes(row.status) && <><button className="button secondary" onClick={() => setForm({ kind: row.kind, edit: { ...row, status: 'Closed', data: { ...row.data, outcome: 'Won' } } })}>Record won outcome</button><button className="button secondary" onClick={() => setForm({ kind: row.kind, edit: { ...row, status: 'Lost', data: { ...row.data, outcome: 'Lost' } } })}>Mark lost</button></>}
        {row.kind === 'lead' && <button className="button secondary" disabled={busy || row.data.qualification_status !== 'Qualified' || row.status === 'Do Not Contact'} onClick={() => runAction('create-deal')} title={row.data.qualification_status !== 'Qualified' ? 'Edit the lead and set qualification to Qualified first' : ''}><Target size={14} />Create deal</button>}
        {['lead', 'prospect'].includes(row.kind) && <button className="button secondary" disabled={busy || row.status === 'Do Not Contact'} onClick={() => runAction('create-customer')}><Users size={14} />Create customer</button>}
        {row.kind === 'customer' && <><button className="button secondary" onClick={() => setForm({ kind: 'opportunity', party: row.id })}><Target size={14} />New deal</button><button className="button secondary" onClick={() => setForm({ kind: 'contact', party: row.id })}><Users size={14} />Add contact</button><button className="button secondary" onClick={() => setForm({ kind: 'service-request', party: row.id })}>New service request</button></>}
        {ctx.catalog.activity.party.includes(row.kind) && <button className="button secondary" onClick={() => setForm({ kind: 'activity', party: row.id })}><Plus size={14} />Log activity / follow-up</button>}
      </div>}
      {row.kind === 'lead' && row.data.qualification_status !== 'Qualified' && !row.archived && <p className="crm-muted">Qualify the enquiry before creating a deal. Creating a customer does not confirm a sale.</p>}
      <nav className="crm-detail-tabs" aria-label="Record sections">{['Details', 'History', 'Related records'].map(t => <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{t}{t === 'History' ? ` (${detail.events.length})` : t === 'Related records' ? ` (${detail.related.length})` : ''}</button>)}</nav>
      {tab === 'Details' ? <dl className="crm-detail-grid"><div><dt>Company</dt><dd>{row.company}</dd></div><div><dt>Owner</dt><dd>{row.owner || 'Unassigned'}</dd></div>{row.party_id && <div><dt>Related {ctx.catalog[row.party_kind]?.label.toLowerCase()}</dt><dd><button className="textButton" onClick={() => ctx.onNavigate(`/crm/${row.party_kind}/${row.party_id}`)}>{row.party_title}<ArrowRight size={13} /></button></dd></div>}{WORK.includes(row.kind) && <><div><dt>Next action</dt><dd>{row.next_action || '—'}</dd></div><div><dt>Follow-up due</dt><dd className={row.due_date && row.due_date < today() && !CLOSED.includes(row.status) ? 'crm-overdue' : ''}>{dateLabel(row.due_date)}</dd></div></>}{spec.fields.map(f => <div className={['textarea', 'maintenance-items'].includes(f.type) ? 'wide' : ''} key={f.key}><dt>{f.label}</dt><dd>{f.type === 'money' ? money(row.data[f.key], row.data.currency) : f.type === 'date' ? dateLabel(String(row.data[f.key] || '') || null) : text(row.data[f.key])}</dd></div>)}</dl> : tab === 'History' ? <div className="crm-history">{detail.events.map(event => <article key={event.id}><span className="crm-history-dot" /><div><b>{event.action}</b>{event.detail && <p>{event.detail}</p>}<small>{dateLabel(event.created_at, true)}</small></div></article>)}</div> : detail.related.length ? <RecordRows rows={detail.related} ctx={ctx} compact /> : <Empty title="No linked records yet" description="Deals, contacts and activities linked to this record will appear here." />}
    </section>
    {form && <RecordForm kind={form.kind} existing={form.edit} initialParty={form.party} ctx={ctx} onClose={() => setForm(null)} onSaved={saved => { setForm(null); ctx.onChange(); ctx.notify(`${ctx.catalog[saved.kind].label} saved`); if (saved.id !== row.id) ctx.onNavigate(recordPath(saved)); }} />}
    {confirm && <Dialog title={row.archived ? 'Restore record?' : 'Archive record?'} onClose={() => !busy && setConfirm(false)}><p>{row.archived ? 'This record will return to active lists.' : 'The record will leave active lists. Its data and history will be retained, and you can restore it later.'}</p><div className="modalActions"><button className="button secondary" disabled={busy} onClick={() => setConfirm(false)}>Keep as is</button><button className="button primary" disabled={busy} onClick={() => runAction('archive')}>{busy ? 'Saving…' : row.archived ? 'Restore record' : 'Archive record'}</button></div></Dialog>}
  </div>;
}

function Dialog({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const container = ref.current!;
    const focusable = () => Array.from(container.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex="0"]')).filter(e => e.getClientRects().length);
    (container.querySelector<HTMLElement>('input:not([disabled]), textarea:not([disabled]), select:not([disabled])') || focusable()[0])?.focus();
    const keydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
      if (e.key === 'Tab') { const items = focusable(); const first = items[0], last = items[items.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); } }
    };
    document.addEventListener('keydown', keydown);
    return () => { document.removeEventListener('keydown', keydown); previous?.focus(); };
  }, []);
  return <div className="modalShade crm-modal-shade"><section className="modal crm-modal" ref={ref} role="dialog" aria-modal="true" aria-label={title}><header><h2>{title}</h2><button className="iconButton" type="button" onClick={onClose} aria-label="Close dialog"><X size={18} /></button></header>{children}</section></div>;
}

function defaultDraft(kind: string, spec: Definition, ctx: Context, initialParty?: number): Draft {
  const data: Record<string, unknown> = {};
  for (const f of spec.fields) {
    data[f.key] = f.type === 'checkbox' ? false : f.type === 'maintenance-items' ? [] : f.type === 'select' ? f.options[0] || '' : f.type === 'date' && f.required ? today() : '';
  }
  if (kind === 'opportunity') Object.assign(data, { amount: '0', probability: '0', currency: ctx.lookups.find(r => r.kind === 'crm-settings')?.data.default_currency || 'PKR', sales_stage: 'Qualification', outcome: 'In progress' });
  if (kind === 'service-request') data.priority = 'Medium';
  return { title: spec.singleton ? spec.label : '', status: spec.default_status, owner: '', next_action: '', due_date: null, party_id: initialParty || null, data };
}

function RecordForm({ kind, existing, initialParty, ctx, onClose, onSaved }: { kind: string; existing?: CRMRecord; initialParty?: number; ctx: Context; onClose: () => void; onSaved: (row: CRMRecord) => void }) {
  const spec = ctx.catalog[kind];
  const [draft, setDraft] = useState<Draft>(() => existing ? { title: existing.title, status: existing.status, owner: existing.owner, next_action: existing.next_action, due_date: existing.due_date, party_id: existing.party_id, data: { ...existing.data }, version: existing.version } : defaultDraft(kind, spec, ctx, initialParty));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cancelConfirmed, setCancelConfirmed] = useState(false);
  const readOnly = existing && ['maintenance-schedule', 'maintenance-visit'].includes(kind) && existing.status === 'Submitted';
  const update = (key: keyof Draft, value: unknown) => setDraft(old => ({ ...old, [key]: value }));
  const updateData = (key: string, value: unknown) => setDraft(old => ({ ...old, data: { ...old.data, [key]: value } }));
  const related = ctx.lookups.filter(r => spec.party.includes(r.kind));
  let statuses = spec.statuses;
  if (['lead', 'opportunity'].includes(kind)) statuses = statuses.filter(s => !SYSTEM_STATUSES.includes(s) || s === existing?.status);
  if (['maintenance-schedule', 'maintenance-visit'].includes(kind)) statuses = !existing ? ['Draft'] : existing.status === 'Submitted' ? ['Cancelled'] : ['Draft', 'Submitted', 'Cancelled'];
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const body = readOnly ? { ...draft, status: 'Cancelled' } : draft;
      const saved = await request<CRMRecord>(existing ? `/record/${existing.id}` : `/records/${kind}`, ctx.company, { method: existing ? 'PUT' : 'POST', body: JSON.stringify(body) });
      onSaved(saved);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const renderField = (f: Field) => <DataField key={f.key} field={{ ...f, required: f.required || f.key === 'lost_reason' && ['Closed', 'Lost'].includes(draft.status) || f.key === 'resolution' && ['Resolved', 'Closed'].includes(draft.status) }} value={draft.data[f.key]} onChange={value => updateData(f.key, value)} ctx={ctx} />;
  return <Dialog title={readOnly ? 'Cancel submitted document' : `${existing ? 'Edit' : 'New'} ${spec.label.toLowerCase()}`} onClose={() => !busy && onClose()}>
    <form onSubmit={save}>
      {error && <ErrorBox message={error} />}
      {readOnly ? <><p>Submitted maintenance documents are read-only. Cancellation keeps the original document and its history. Create a new draft for revised work.</p><label className="crm-check"><input type="checkbox" checked={cancelConfirmed} onChange={e => setCancelConfirmed(e.target.checked)} required />Cancel this submitted document</label></> : <>
        <div className="crm-form-grid"><label className="fieldLabel wide">{kind === 'lead' || kind === 'contact' ? 'Full name / enquiry name' : kind === 'customer' ? 'Customer name' : 'Name / subject'}{' *'}<input autoFocus required maxLength={200} value={draft.title} onChange={e => update('title', e.target.value)} /></label>
          <label className="fieldLabel">Status<select value={draft.status} onChange={e => update('status', e.target.value)}>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>
          {!spec.singleton && <label className="fieldLabel">Responsible person<input maxLength={200} list="crm-owner-options" value={draft.owner} onChange={e => update('owner', e.target.value)} placeholder="Name of the person handling this" /><datalist id="crm-owner-options">{ctx.lookups.filter(r => r.kind === 'sales-person' && r.status === 'Active').map(r => <option key={r.id} value={r.title} />)}</datalist></label>}
          {spec.party.length > 0 && <label className="fieldLabel wide">Related {spec.party.map(k => ctx.catalog[k]?.label.toLowerCase()).join(' / ')}{!['customer', 'contact', 'activity', 'appointment', 'communication'].includes(kind) && ' *'}<select required={!['customer', 'contact', 'activity', 'appointment', 'communication'].includes(kind)} value={draft.party_id || ''} onChange={e => update('party_id', e.target.value ? Number(e.target.value) : null)}><option value="">Select a related record</option>{related.map(r => <option key={r.id} value={r.id}>{r.title} · {ctx.catalog[r.kind]?.label} #{r.id}</option>)}</select>{!related.length && <small>Add a {spec.party.map(k => ctx.catalog[k]?.label.toLowerCase()).join(' or ')} first.</small>}</label>}
          {spec.fields.filter(f => !f.advanced).map(renderField)}
          {WORK.includes(kind) && <><label className="fieldLabel">Next action<input maxLength={500} value={draft.next_action} onChange={e => update('next_action', e.target.value)} placeholder="For example: call to confirm requirements" /></label><label className="fieldLabel">Follow-up due<input type="date" value={draft.due_date || ''} onChange={e => update('due_date', e.target.value || null)} /></label></>}
        </div>
        {spec.fields.some(f => f.advanced) && <details className="crm-extra-fields"><summary>Additional details</summary><div className="crm-form-grid">{spec.fields.filter(f => f.advanced).map(renderField)}</div></details>}
        {['email-campaign', 'sms-center'].includes(kind) && <p className="crm-muted">Saving creates a draft or plan. No messages will be sent.</p>}
        {kind === 'opportunity' && draft.data.outcome === 'Won' && <p className="crm-muted">A won outcome records the sales team's decision. Orders, invoices, revenue and payment are confirmed separately in Selling and Accounts.</p>}
      </>}
      <div className="modalActions"><button type="button" className="button secondary" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" className="button primary" disabled={busy || (readOnly && !cancelConfirmed)}><Check size={15} />{busy ? 'Saving…' : readOnly ? 'Cancel document' : 'Save record'}</button></div>
    </form>
  </Dialog>;
}

function DataField({ field: f, value, onChange, ctx }: { field: Field; value: unknown; onChange: (value: unknown) => void; ctx: Context }) {
  const label = <>{f.label}{f.required && ' *'}</>;
  if (f.type === 'checkbox') return <label className="crm-check"><input type="checkbox" checked={Boolean(value)} onChange={e => onChange(e.target.checked)} />{label}</label>;
  if (f.type === 'maintenance-items') {
    const items = (Array.isArray(value) ? value : []) as { item: string; scheduled_date: string }[];
    return <fieldset className="crm-maintenance-items wide"><legend>{label}</legend>{items.map((item, i) => <div key={i}><input required aria-label={`Item ${i + 1}`} placeholder="Item / equipment" value={item.item} onChange={e => onChange(items.map((v, j) => j === i ? { ...v, item: e.target.value } : v))} /><input required type="date" aria-label={`Scheduled date ${i + 1}`} value={item.scheduled_date} onChange={e => onChange(items.map((v, j) => j === i ? { ...v, scheduled_date: e.target.value } : v))} /><button type="button" className="iconButton" aria-label={`Remove item ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))}><X size={14} /></button></div>)}<button type="button" className="button secondary" onClick={() => onChange([...items, { item: '', scheduled_date: today() }])}><Plus size={14} />Add item / visit</button></fieldset>;
  }
  const options = [...new Set([...f.options, ...ctx.lookups.filter(r => f.reference.includes(r.kind) && ['Active', 'Planned'].includes(r.status)).map(r => r.title), ...(value ? [String(value)] : [])])];
  return <label className={`fieldLabel ${f.type === 'textarea' ? 'wide' : ''}`}>{label}{f.type === 'textarea' ? <textarea required={f.required} maxLength={20000} rows={3} value={String(value || '')} onChange={e => onChange(e.target.value)} /> : ['select', 'lookup'].includes(f.type) ? <><select required={f.required} value={String(value ?? '')} onChange={e => onChange(e.target.value)}><option value="">Select {f.label.toLowerCase()}</option>{options.map(option => <option key={option}>{option}</option>)}</select>{f.type === 'lookup' && !options.length && <small>Add options under CRM → More → CRM setup.</small>}</> : <input required={f.required} type={f.type === 'money' || f.type === 'percent' ? 'number' : f.type} min={['money', 'percent'].includes(f.type) ? 0 : undefined} max={f.type === 'percent' ? 100 : undefined} step={f.type === 'money' ? '0.01' : f.type === 'percent' ? '0.1' : undefined} maxLength={20000} value={String(value ?? '')} onChange={e => onChange(e.target.value)} />}</label>;
}

function More({ ctx }: { ctx: Context }) {
  return <div className="crm-stack"><div className="crm-guidance">Manage contacts, customer service tools, marketing records and CRM setup.</div>{crmGroups.map(group => <section className="card crm-panel" key={group.title}><div className="cardHead"><div><h2>{group.title}</h2><p>{group.description}</p></div></div><div className="crm-link-grid">{group.kinds.map(kind => <button key={kind} className="crm-tool-link" onClick={() => ctx.onNavigate(`/crm/${kind}`)}><span>{ctx.catalog[kind]?.label}</span><ChevronRight size={16} /></button>)}</div></section>)}</div>;
}

function Breakdown({ values }: { values: Record<string, number> }) {
  const total = Object.values(values).reduce((a, b) => a + b, 0);
  return total ? <div className="crm-breakdown">{Object.entries(values).map(([label, count]) => <div key={label}><div><span>{label}</span><b>{count}</b></div><progress max={total} value={count} aria-label={`${label}: ${count}`} /></div>)}</div> : <p className="crm-muted">No matching saved records yet.</p>;
}

function Reports({ summary, selected, ctx }: { summary: Summary | null; selected: string; ctx: Context }) {
  const [rows, setRows] = useState<CRMRecord[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [owner, setOwner] = useState('');
  const reportKind = ['lead-details', 'prospects-engaged-but-not-converted', 'lead-owner-efficiency'].includes(selected) ? 'lead' : 'opportunity';
  useEffect(() => {
    const abort = new AbortController(); setBusy(true); setError('');
    async function load() {
      const all: CRMRecord[] = []; let offset = 0;
      while (!abort.signal.aborted) {
        const page = await request<{ items: CRMRecord[]; total: number }>(`/records/${reportKind}`, ctx.company, { signal: abort.signal }, { offset: String(offset), limit: '100' });
        all.push(...page.items); offset += page.items.length;
        if (offset >= page.total || !page.items.length) break;
      }
      if (!abort.signal.aborted) setRows(all);
    }
    load().catch(e => { if (!abort.signal.aborted) setError(e.message); }).finally(() => { if (!abort.signal.aborted) setBusy(false); });
    return () => abort.abort();
  }, [selected, ctx.company, reportKind, summary]);
  const filtered = useMemo(() => rows.filter(r => (!from || r.created_at.slice(0, 10) >= from) && (!to || r.created_at.slice(0, 10) <= to) && (!owner || r.owner === owner) && (selected !== 'prospects-engaged-but-not-converted' || ['Open', 'Replied', 'Interested'].includes(r.status))), [rows, from, to, owner, selected]);
  const counts = (getKey: (r: CRMRecord) => string) => filtered.reduce<Record<string, number>>((result, r) => { const key = getKey(r); result[key] = (result[key] || 0) + 1; return result; }, {});
  const unsupported = ['sales-analytics', 'first-response-time-for-opportunity', 'campaign-efficiency'].includes(selected);
  const exportReport = () => {
    const safe = (v: unknown) => { const s = String(v ?? ''); return '"' + (s.trimStart().match(/^[=+@-]/) ? "'" : '') + s.replace(/"/g, '""') + '"'; };
    const lines = [['ID', 'Name', 'Status', 'Owner', 'Stage', 'Value', 'Currency', 'Next action', 'Due date'], ...filtered.map(r => [r.code, r.title, r.status, r.owner, r.data.sales_stage || '', r.data.amount || '', r.data.currency || '', r.next_action, r.due_date || ''])];
    const url = URL.createObjectURL(new Blob(['\ufeff' + lines.map(line => line.map(safe).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `crm-${selected}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  if (!summary) return null;
  return <div className="crm-stack"><nav className="crm-report-nav" aria-label="CRM reports"><button className={selected === 'reports' ? 'active' : ''} onClick={() => ctx.onNavigate('/crm/reports')}>CRM summary</button>{Object.entries(legacyReports).map(([key, title]) => <button className={selected === key ? 'active' : ''} key={key} onClick={() => ctx.onNavigate(`/crm/${key}`)}>{title}</button>)}</nav>
    {selected === 'reports' ? <><section className="card crm-panel"><h2>Sales outcomes</h2><p className="crm-muted">Recorded CRM outcomes; confirmed orders and revenue remain in Selling.</p><Breakdown values={summary.outcomes} /></section><div className="crm-two-columns"><section className="card crm-panel"><h2>Lead sources</h2><Breakdown values={summary.source_counts} /></section><section className="card crm-panel"><h2>Open opportunity stages</h2><Breakdown values={summary.stages} /></section><section className="card crm-panel"><h2>Service request status</h2><Breakdown values={summary.service_status} /></section><section className="card crm-panel"><h2>Open workload by owner</h2><Breakdown values={summary.owners} /></section><section className="card crm-panel"><h2>Loss reasons</h2><Breakdown values={summary.lost_reasons} /></section><section className="card crm-panel"><h2>Expected pipeline by currency</h2>{Object.entries(summary.pipeline).map(([currency, value]) => <p key={currency}>{currency}: <b>{money(value, currency)}</b> · weighted {money(summary.weighted[currency], currency)}</p>)}{!Object.keys(summary.pipeline).length && <p className="crm-muted">No open deals yet.</p>}</section></div><p className="crm-muted">Calculated from saved CRM records for {ctx.company}. Pipeline values are estimates, not booked revenue.</p></> : unsupported ? <section className="card crm-panel"><h2>{legacyReports[selected]}</h2><p className="crm-muted">{selected === 'sales-analytics' ? 'Booked sales analytics needs confirmed orders and invoices from Selling. This CRM release does not change those modules.' : selected === 'first-response-time-for-opportunity' ? 'Reliable first-response timing needs connected inbound and outbound communication events. Manual logs are retained, but are not treated as measured response times.' : 'Campaign efficiency needs delivery, response and attribution data from connected marketing channels. Campaign plans and lead sources can be recorded now.'}</p><button className="button secondary" onClick={() => ctx.onNavigate('/crm/reports')}>View available CRM reports<ArrowRight size={14} /></button></section> : <section className="card crm-panel"><div className="cardHead"><div><h2>{legacyReports[selected]}</h2><p>{filtered.length} saved records · filters use record creation date</p></div><button className="button secondary" disabled={busy || !!error} onClick={exportReport}><Download size={14} />Export filtered report</button></div><div className="crm-report-filters"><label className="fieldLabel">From<input type="date" value={from} onChange={e => setFrom(e.target.value)} /></label><label className="fieldLabel">To<input type="date" min={from} value={to} onChange={e => setTo(e.target.value)} /></label><label className="fieldLabel">Owner<select value={owner} onChange={e => setOwner(e.target.value)}><option value="">All owners</option>{[...new Set(rows.map(r => r.owner).filter(Boolean))].map(name => <option key={name}>{name}</option>)}</select></label></div>{error ? <ErrorBox message={error} /> : busy ? <div className="crm-loading">Loading report…</div> : <>{selected === 'lead-owner-efficiency' ? <><p className="crm-muted">Lead counts by owner. Response-time and revenue efficiency require additional integration.</p><Breakdown values={counts(r => r.owner || 'Unassigned')} /></> : selected.includes('stage') || selected === 'sales-pipeline-analytics' ? <Breakdown values={counts(r => String(r.data.sales_stage || 'Not set'))} /> : null}{filtered.length ? <RecordRows rows={filtered} ctx={ctx} compact /> : <Empty title="No matching records" description="Adjust the date or owner filters, or add CRM records." />}</>}</section>}
  </div>;
}
