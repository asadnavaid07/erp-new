import { useEffect, useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { request, type Summary } from './api';

/** The newer ERP overview keeps its design; only the CRM tile uses live data. */
export default function CRMOverviewCard({ company, onNavigate }: { company: string; onNavigate: (path: string) => void }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    setSummary(null); setLoading(true); setError('');
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    request<Summary>('/summary', company, { signal: abort.signal }, { today })
      .then(setSummary)
      .catch(e => { if (!abort.signal.aborted) setError(e.message); })
      .finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [company, revision]);

  return <section className="card overviewModuleCard">
    <div className="cardHead"><div><span className="boardEyebrow">WORKSPACE</span><h2>CRM</h2></div><button className="textButton" onClick={() => onNavigate('/crm/dashboard')}>Open <ArrowRight size={15}/></button></div>
    {loading ? <div className="overviewEmpty" role="status">Loading CRM records…</div> : error ? <div className="overviewEmpty" role="alert"><p>CRM could not connect. Start the backend and retry.</p><button className="textButton" onClick={() => setRevision(v => v + 1)}><RefreshCw size={13}/>Retry CRM</button></div> : summary && <>
      <div className="overviewStats">
        <div className="overviewStat"><span>Active leads</span><strong>{summary.counts.leads}</strong></div>
        <div className="overviewStat"><span>Open deals</span><strong>{summary.counts.deals}</strong></div>
        <div className="overviewStat"><span>Open service requests</span><strong>{summary.counts.service}</strong></div>
      </div>
      <div className="overviewReportLinks"><span>Saved CRM records</span><span>{summary.counts.overdue} follow-ups overdue</span></div>
    </>}
  </section>;
}
