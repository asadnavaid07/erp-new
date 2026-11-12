import React from 'react';

interface Props {
  status: string;
}

export const ProcurementStatusBadge: React.FC<Props> = ({ status }) => {
  const norm = (status || '').toLowerCase().trim();

  let bg = '#f1f5f9';
  let color = '#475569';
  let border = '#cbd5e1';

  if (norm.includes('approved') || norm.includes('verified') || norm.includes('active') || norm.includes('completed')) {
    bg = '#ecfdf5';
    color = '#047857';
    border = '#a7f3d0';
  } else if (norm.includes('pending') || norm.includes('review') || norm.includes('draft') || norm.includes('wait')) {
    bg = '#fffbeb';
    color = '#b45309';
    border = '#fde68a';
  } else if (norm.includes('reject') || norm.includes('fail') || norm.includes('discrepancy')) {
    bg = '#fef2f2';
    color = '#b91c1c';
    border = '#fecaca';
  } else if (norm.includes('return')) {
    bg = '#faf5ff';
    color = '#7e22ce';
    border = '#e9d5ff';
  } else if (norm.includes('suspend') || norm.includes('cancel')) {
    bg = '#f8fafc';
    color = '#64748b';
    border = '#94a3b8';
  }

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        padding: '3px 8px',
        borderRadius: '9999px',
        fontSize: '11px',
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: '0.04em',
        backgroundColor: bg,
        color: color,
        border: `1px solid ${border}`,
        whiteSpace: 'nowrap'
      }}
    >
      <span
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          backgroundColor: color
        }}
      />
      {status}
    </span>
  );
};
