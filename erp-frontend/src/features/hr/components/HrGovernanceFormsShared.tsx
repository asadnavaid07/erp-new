import { api } from '../../../services/api';
import { openOfficialHtmlPrintWindow } from '../../../components/OfficialLetterhead';

export interface HrGovernanceFormRecord {
  id: number;
  form_code: string;
  title: string;
  subject_name: string;
  subject_code: string;
  department: string;
  status: string;
  submitted_by: string;
  submitted_by_user_id: number;
  payload: Record<string, any>;
  created_at?: string | null;
  updated_at?: string | null;
}

export async function fetchGovernanceForms(formCode?: string): Promise<HrGovernanceFormRecord[]> {
  try {
    const q = formCode ? `?form_code=${encodeURIComponent(formCode)}` : '';
    const res = await api<{ items: HrGovernanceFormRecord[] }>(`/api/hr/governance-forms${q}`);
    return res.items || [];
  } catch {
    return [];
  }
}

export async function createGovernanceForm(body: {
  form_code: string;
  title: string;
  subject_name: string;
  subject_code?: string;
  department?: string;
  status?: string;
  payload: Record<string, any>;
}): Promise<HrGovernanceFormRecord> {
  const res = await api<{ ok: boolean; item: HrGovernanceFormRecord }>('/api/hr/governance-forms', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return res.item;
}

export async function updateGovernanceForm(
  id: number,
  body: { status?: string; payload?: Record<string, any> }
): Promise<HrGovernanceFormRecord> {
  const res = await api<{ ok: boolean; item: HrGovernanceFormRecord }>(`/api/hr/governance-forms/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  return res.item;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderSummaryRows(entries: Array<[string, unknown]>): string {
  return `
    <table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:11.5px;border:1px solid #cbd5e1;">
      <tbody>
        ${entries
          .filter(([, val]) => val !== undefined && val !== null && String(val).trim() !== '')
          .map(
            ([label, val]) => `
              <tr style="border-bottom:1px solid #e2e8f0;">
                <td style="width:34%;padding:7px 10px;background:#f8fafc;font-weight:600;color:#334155;">${escapeHtml(label)}</td>
                <td style="padding:7px 10px;color:#0f172a;">${escapeHtml(val)}</td>
              </tr>`
          )
          .join('')}
      </tbody>
    </table>
  `;
}

export function printGovernanceForm(record: HrGovernanceFormRecord, onBlocked?: (msg: string) => void): void {
  const p = record.payload || {};
  const metaLines = [
    `Form No: ${escapeHtml(record.form_code)}`,
    `Status: ${escapeHtml(record.status)}`,
    `Date: ${record.created_at ? new Date(record.created_at).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB')}`,
  ];

  let bodyHtml = '';

  if (record.form_code === 'ARG-HR-F01') {
    const checks: Array<{ item: string; status: string; date?: string; initials?: string }> = p.checks || [];
    bodyHtml = `
      ${renderSummaryRows([
        ['Candidate Full Name', record.subject_name],
        ['Proposed Designation / Grade', p.designation],
        ['SBU / Department', record.department],
        ['Proposed Joining Date', p.joiningDate],
        ['Hiring Manager', p.hiringManager],
        ['Outstanding Checks / Restrictions', p.outstandingChecks || 'None'],
        ['Authorised Decision By', p.authorisedBy || 'Pending'],
      ])}
      <div style="font-weight:700;font-size:12px;color:#0f172a;margin:10px 0 6px;">Verification Checklist</div>
      <table style="width:100%;border-collapse:collapse;font-size:11px;border:1px solid #cbd5e1;margin-bottom:16px;">
        <thead>
          <tr style="background:#1b5fb2;color:#ffffff;text-align:left;">
            <th style="padding:6px 8px;">Verification Item</th>
            <th style="padding:6px 8px;width:90px;">Status</th>
            <th style="padding:6px 8px;width:90px;">Date</th>
            <th style="padding:6px 8px;width:80px;">Initials</th>
          </tr>
        </thead>
        <tbody>
          ${checks
            .map(
              (c) => `<tr style="border-bottom:1px solid #e2e8f0;">
                <td style="padding:5px 8px;">${escapeHtml(c.item)}</td>
                <td style="padding:5px 8px;font-weight:600;">${escapeHtml(c.status)}</td>
                <td style="padding:5px 8px;">${escapeHtml(c.date || '—')}</td>
                <td style="padding:5px 8px;">${escapeHtml(c.initials || '—')}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:24px;text-align:center;font-size:11px;">
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">HR Officer</div><div>${escapeHtml(record.submitted_by)}</div></div>
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">Hiring Manager</div><div>${escapeHtml(p.hiringManager || '—')}</div></div>
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">Group Director</div><div>If Required</div></div>
      </div>
    `;
  } else if (record.form_code === 'ARG-HR-F09') {
    const items: Array<{ description: string; assetTag: string; qty: number; condition: string; action: string }> = p.items || [];
    bodyHtml = `
      ${renderSummaryRows([
        ['Employee Name / ID', `${record.subject_name} (${record.subject_code || 'N/A'})`],
        ['Designation / Department', `${p.designation || 'Staff'} / ${record.department}`],
        ['Date of Issuance / Return', p.actionDate],
        ['Issuing Officer', p.issuingOfficer],
      ])}
      <table style="width:100%;border-collapse:collapse;font-size:11px;border:1px solid #cbd5e1;margin-bottom:14px;">
        <thead>
          <tr style="background:#1b5fb2;color:#ffffff;text-align:left;">
            <th style="padding:6px 8px;">Item Description</th>
            <th style="padding:6px 8px;">Asset Tag / Serial</th>
            <th style="padding:6px 8px;width:55px;text-align:center;">Qty</th>
            <th style="padding:6px 8px;width:95px;">Condition</th>
            <th style="padding:6px 8px;width:75px;">Action</th>
          </tr>
        </thead>
        <tbody>
          ${items
            .map(
              (it) => `<tr style="border-bottom:1px solid #e2e8f0;">
                <td style="padding:6px 8px;font-weight:600;">${escapeHtml(it.description)}</td>
                <td style="padding:6px 8px;">${escapeHtml(it.assetTag)}</td>
                <td style="padding:6px 8px;text-align:center;">${escapeHtml(it.qty)}</td>
                <td style="padding:6px 8px;">${escapeHtml(it.condition)}</td>
                <td style="padding:6px 8px;font-weight:700;">${escapeHtml(it.action)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
      <p style="font-size:10.5px;color:#334155;line-height:1.5;margin:10px 0 22px;">
        <strong>Employee Acknowledgement:</strong> I have received/returned the items listed above and accept full responsibility for safekeeping, reasonable care, and proper use in accordance with Group policy.
      </p>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px;text-align:center;font-size:11px;">
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">Employee</div><div>${escapeHtml(record.subject_name)}</div></div>
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">Issuing Officer</div><div>${escapeHtml(p.issuingOfficer || '—')}</div></div>
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">HR / Admin</div><div>${escapeHtml(record.submitted_by)}</div></div>
      </div>
    `;
  } else if (record.form_code === 'ARG-HR-F16') {
    const criteria: Array<{ criterion: string; rating: string; comments: string }> = p.criteria || [];
    bodyHtml = `
      ${renderSummaryRows([
        ['Intern Name', record.subject_name],
        ['Mentor Name / Designation', p.mentorName],
        ['Department', record.department],
        ['Evaluation Period', p.evaluationPeriod],
      ])}
      <table style="width:100%;border-collapse:collapse;font-size:11px;border:1px solid #cbd5e1;margin-bottom:20px;">
        <thead>
          <tr style="background:#1b5fb2;color:#ffffff;text-align:left;">
            <th style="padding:6px 8px;width:32%;">Criterion</th>
            <th style="padding:6px 8px;width:18%;">Rating</th>
            <th style="padding:6px 8px;">Comments</th>
          </tr>
        </thead>
        <tbody>
          ${criteria
            .map(
              (c) => `<tr style="border-bottom:1px solid #e2e8f0;">
                <td style="padding:6px 8px;font-weight:600;">${escapeHtml(c.criterion)}</td>
                <td style="padding:6px 8px;font-weight:700;color:#1b5fb2;">${escapeHtml(c.rating)}</td>
                <td style="padding:6px 8px;">${escapeHtml(c.comments || '—')}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:20px;text-align:center;font-size:11px;">
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">Mentor</div><div>${escapeHtml(p.mentorName || '—')}</div></div>
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">Department Head</div><div>${escapeHtml(p.deptHeadName || 'Verified')}</div></div>
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">HR</div><div>${escapeHtml(record.submitted_by)}</div></div>
      </div>
    `;
  } else if (record.form_code === 'ARG-HR-F26') {
    const items: Array<{ item: string; cleared: boolean; clearedBy: string; dateSign: string }> = p.checklist || [];
    bodyHtml = `
      ${renderSummaryRows([
        ['Employee Name / ID', `${record.subject_name} (${record.subject_code || 'N/A'})`],
        ['Designation / Department', `${p.designation || 'Staff'} / ${record.department}`],
        ['Last Working Day', p.lastWorkingDay],
        ['Reason for Exit', p.reasonForExit],
      ])}
      <table style="width:100%;border-collapse:collapse;font-size:11px;border:1px solid #cbd5e1;margin-bottom:20px;">
        <thead>
          <tr style="background:#1b5fb2;color:#ffffff;text-align:left;">
            <th style="padding:6px 8px;">Clearance Item</th>
            <th style="padding:6px 8px;width:90px;">Status</th>
            <th style="padding:6px 8px;width:140px;">Cleared By</th>
            <th style="padding:6px 8px;width:110px;">Date / Sign</th>
          </tr>
        </thead>
        <tbody>
          ${items
            .map(
              (c) => `<tr style="border-bottom:1px solid #e2e8f0;">
                <td style="padding:5px 8px;">${escapeHtml(c.item)}</td>
                <td style="padding:5px 8px;font-weight:700;color:${c.cleared ? '#16a34a' : '#b45309'};">${c.cleared ? 'Cleared' : 'Pending'}</td>
                <td style="padding:5px 8px;">${escapeHtml(c.clearedBy || '—')}</td>
                <td style="padding:5px 8px;">${escapeHtml(c.dateSign || '—')}</td>
              </tr>`
            )
            .join('')}
        </tbody>
      </table>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:14px;text-align:center;font-size:10.5px;">
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">Employee</div><div>${escapeHtml(record.subject_name)}</div></div>
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">Line Manager</div><div>${escapeHtml(p.lineManager || '—')}</div></div>
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">HR</div><div>${escapeHtml(record.submitted_by)}</div></div>
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">Finance</div><div>${escapeHtml(p.financeClearedBy || 'Pending')}</div></div>
      </div>
    `;
  } else {
    // Generic structured layout for F02, F04-F08, F14, F15
    const rows: Array<[string, unknown]> = [
      ['Subject / Employee / Intern', `${record.subject_name}${record.subject_code ? ` (${record.subject_code})` : ''}`],
      ['Department / SBU', record.department],
    ];
    Object.entries(p).forEach(([k, v]) => {
      if (v !== undefined && v !== null && typeof v !== 'object') {
        const pretty = k
          .replace(/([A-Z])/g, ' $1')
          .replace(/^./, (s) => s.toUpperCase());
        rows.push([pretty, v]);
      }
    });
    bodyHtml = `
      ${p.declarationText ? `<div style="padding:12px 14px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;font-size:11.5px;line-height:1.6;margin-bottom:14px;color:#1e293b;">${escapeHtml(p.declarationText)}</div>` : ''}
      ${renderSummaryRows(rows)}
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:30px;margin-top:26px;text-align:center;font-size:11px;">
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">Employee / Candidate / Intern</div><div>${escapeHtml(record.subject_name)}</div></div>
        <div><div style="border-top:1px dashed #64748b;padding-top:5px;font-weight:700;">HR / Authorised Signatory</div><div>${escapeHtml(record.submitted_by)}</div></div>
      </div>
    `;
  }

  openOfficialHtmlPrintWindow({
    title: `${record.form_code} — ${record.title}`,
    documentHeading: record.title,
    documentSubtitle: `Human Resources Department | Classification: Internal Confidential | Jurisdiction: Pakistan (Sindh)`,
    documentMetaLines: metaLines,
    bodyHtml,
    onBlocked,
  });
}
