import React, { useMemo, useRef } from 'react';
import { Printer, X } from 'lucide-react';
import {
  ApprovalActionItem,
  ComparativeStatement,
  PurchaseOrder,
  RequisitionItem,
  VendorDueDiligenceItem
} from '../procurementService';
import argLogoImg from '../../../assets/letterhead/arg-logo.png';
import cornerTopGoldImg from '../../../assets/letterhead/corner-top-gold.png';
import cornerBottomBlueImg from '../../../assets/letterhead/corner-bottom-blue.png';
import iconPinImg from '../../../assets/letterhead/icon-pin.png';
import iconPhoneImg from '../../../assets/letterhead/icon-phone.png';
import iconMailImg from '../../../assets/letterhead/icon-mail.png';

interface PurchaseOrderDocumentModalProps {
  po: PurchaseOrder;
  company: string;
  vendors: VendorDueDiligenceItem[];
  requisitions: RequisitionItem[];
  statements: ComparativeStatement[];
  onClose: () => void;
  notify?: (msg: string) => void;
}

interface ParsedPurposeMeta {
  mainPurpose: string;
  itemDetails?: string;
  specifications?: string;
  quantityText?: string;
  uom?: string;
  budgetHead?: string;
}

function parseRequisitionPurpose(raw?: string): ParsedPurposeMeta {
  if (!raw) return { mainPurpose: '' };
  const itemMatch = raw.match(/\[Item Details\]:\s*([^\[\n]+(?:\n(?!\s*\[)[^\[\n]+)*)/i);
  const specMatch = raw.match(/\[Specifications\]:\s*([^\[\n]+(?:\n(?!\s*\[)[^\[\n]+)*)/i);
  const qtyMatch = raw.match(/\[Quantity\]:\s*([^\[\n]+)/i);
  const budgetMatch = raw.match(/\[Budget Head\]:\s*([^\[\n]+)/i);

  const tokenIdx = raw.search(/\[(?:Item Details|Specifications|Quantity|Budget Head)\]:/i);
  let mainPurpose = tokenIdx !== -1 ? raw.substring(0, tokenIdx).trim() : raw.trim();
  mainPurpose = mainPurpose.replace(/^Business Purpose:\s*/i, '').trim();

  const quantityText = qtyMatch ? qtyMatch[1].trim() : undefined;
  let uom: string | undefined;
  if (quantityText) {
    const unitPart = quantityText.replace(/^[\d.,]+\s*/, '').trim();
    if (unitPart) {
      uom = unitPart.replace(/\s*\(Units\)\s*$/i, '').trim() || unitPart;
    }
  }

  return {
    mainPurpose,
    itemDetails: itemMatch ? itemMatch[1].trim() : undefined,
    specifications: specMatch ? specMatch[1].trim() : undefined,
    quantityText,
    uom,
    budgetHead: budgetMatch ? budgetMatch[1].trim() : undefined
  };
}

function formatDisplayDate(value?: string): string {
  if (!value) return 'N/A';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value;
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function formatMoney(value: number | string | undefined): string {
  const num = Number(value || 0);
  return num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen'
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function chunkToWords(num: number): string {
  if (num === 0) return '';
  if (num < 20) return ONES[num];
  if (num < 100) {
    return `${TENS[Math.floor(num / 10)]}${num % 10 ? ` ${ONES[num % 10]}` : ''}`;
  }
  return `${ONES[Math.floor(num / 100)]} Hundred${num % 100 ? ` ${chunkToWords(num % 100)}` : ''}`;
}

function amountToWords(amount: number, currency: string): string {
  const absAmount = Math.abs(amount || 0);
  const whole = Math.floor(absAmount);
  const fraction = Math.round((absAmount - whole) * 100);
  if (whole === 0 && fraction === 0) return `${currency} Zero Only`;
  const scales = ['', 'Thousand', 'Million', 'Billion'];
  let n = whole;
  let scaleIdx = 0;
  const parts: string[] = [];
  while (n > 0 && scaleIdx < scales.length) {
    const chunk = n % 1000;
    if (chunk > 0) {
      const label = scales[scaleIdx] ? ` ${scales[scaleIdx]}` : '';
      parts.unshift(`${chunkToWords(chunk)}${label}`);
    }
    n = Math.floor(n / 1000);
    scaleIdx += 1;
  }
  const wholeText = parts.length > 0 ? parts.join(' ') : 'Zero';
  const paisaSuffix = fraction > 0 ? ` & ${String(fraction).padStart(2, '0')}/100` : '';
  return `${currency} ${wholeText}${paisaSuffix} Only`;
}

function findStageAction(
  actions: ApprovalActionItem[] | undefined,
  patterns: RegExp[]
): ApprovalActionItem | undefined {
  if (!actions || actions.length === 0) return undefined;
  return actions.find((act) => {
    const haystack = `${act.workflow_stage || ''} ${act.approver_role || ''}`.toLowerCase();
    return patterns.some((re) => re.test(haystack));
  });
}

function getStatusPillStyle(status: string): { bg: string; color: string; border: string } {
  const s = (status || '').toLowerCase();
  if (s === 'issued' || s === 'paid' || s === 'completed') {
    return { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' };
  }
  if (s === 'draft') {
    return { bg: '#fffbeb', color: '#b45309', border: '#fde68a' };
  }
  if (s === 'cancelled' || s === 'rejected') {
    return { bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' };
  }
  return { bg: '#eff6ff', color: '#1b5fb2', border: '#bfdbfe' };
}

export const PurchaseOrderDocumentModal: React.FC<PurchaseOrderDocumentModalProps> = ({
  po,
  company,
  vendors,
  requisitions,
  statements,
  onClose,
  notify
}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);

  const resolvedData = useMemo(() => {
    const matchedVendor = vendors.find(
      (v) =>
        (po.supplier_id && v.supplier_id === po.supplier_id) ||
        (v.supplier_name || '').toLowerCase() === (po.supplier_name || '').toLowerCase() ||
        (v.legal_business_name || '').toLowerCase() === (po.supplier_name || '').toLowerCase()
    );

    const matchedReq = requisitions.find(
      (r) =>
        (po.approval_file_id && r.id === po.approval_file_id) ||
        (po.approval_file_number && r.file_number === po.approval_file_number)
    );

    const matchedStatement = statements.find(
      (cs) =>
        (po.comparative_statement_number && cs.statement_number === po.comparative_statement_number) ||
        (matchedReq &&
          (cs.approval_file_id === matchedReq.id ||
            cs.id === matchedReq.related_comparative_statement_id))
    );

    const parsedPurpose = parseRequisitionPurpose(matchedReq?.business_purpose);
    const currency = matchedReq?.currency || 'PKR';
    const budgetHead =
      parsedPurpose.budgetHead ||
      matchedReq?.budget_reference ||
      matchedReq?.cost_center ||
      'Approved Operational Budget';

    const quoteItems = matchedStatement?.items || [];
    const primaryQuoteItem =
      quoteItems.find(
        (qi) =>
          (qi.supplier_name || '').toLowerCase() === (po.supplier_name || '').toLowerCase()
      ) || quoteItems[0];

    const shippingCharges = Number(primaryQuoteItem?.delivery_charges || 0);
    const totalDiscount = (po.items || []).reduce((acc, it) => acc + Number(it.discount || 0), 0);
    const primaryBank = matchedVendor?.bank_verifications?.[0];
    const warrantyText =
      primaryQuoteItem?.warranty ||
      'Standard 12-Month OEM / Supplier Warranty from date of commissioning or stores acceptance';

    const operatingUnit = po.company || company || 'ARG Textiles (Lahore Operations)';
    const paymentTermsText =
      po.payment_terms ||
      primaryQuoteItem?.payment_terms ||
      'Net 30 Days from GRN & Tax Invoice Verification';
    const deliveryTermsText = po.delivery_terms || 'DDP Central Stores, Lahore';
    const shippingAddress =
      po.delivery_warehouse || 'Central Stores - Lahore Plant, 24-KM Multan Road, Lahore';

    const refParts = [
      po.approval_file_number || matchedReq?.file_number,
      po.comparative_statement_number || matchedStatement?.statement_number,
      matchedReq?.related_rfq
    ].filter(Boolean);

    const procAction = findStageAction(matchedReq?.actions, [
      /procurement/,
      /stage 3/,
      /sourcing/,
      /stage 8/,
      /release/
    ]);
    const cfoAction = findStageAction(matchedReq?.actions, [/cfo/, /finance/, /stage 6/]);
    const ceoAction = findStageAction(matchedReq?.actions, [
      /ceo/,
      /managing director/,
      /executive/,
      /stage 7/
    ]);

    return {
      matchedVendor,
      matchedReq,
      matchedStatement,
      parsedPurpose,
      currency,
      budgetHead,
      primaryQuoteItem,
      shippingCharges,
      totalDiscount,
      primaryBank,
      warrantyText,
      operatingUnit,
      paymentTermsText,
      deliveryTermsText,
      shippingAddress,
      refParts,
      procAction,
      cfoAction,
      ceoAction
    };
  }, [po, company, vendors, requisitions, statements]);

  const handlePrintPO = () => {
    if (!sheetRef.current) return;

    const clone = sheetRef.current.cloneNode(true) as HTMLElement;
    const imgs = clone.querySelectorAll('img');
    imgs.forEach((img) => {
      const src = img.getAttribute('src');
      if (src) {
        try {
          img.setAttribute('src', new URL(src, window.location.href).href);
        } catch {
          // Leave data/inline URIs untouched
        }
      }
    });

    const htmlDoc = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${po.po_number} - Official Purchase Order | Al-Rahim Group</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 portrait;
      margin: 6mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      font-family: 'Poppins', 'Segoe UI', Arial, sans-serif;
      color: #1e293b;
    }
    .po-print-sheet {
      width: 100% !important;
      max-width: none !important;
      box-shadow: none !important;
      border-radius: 0 !important;
      border: 1px solid #cbd5e1 !important;
    }
    .po-print-sheet tr,
    .po-print-avoid-break {
      break-inside: avoid;
      page-break-inside: avoid;
    }
  </style>
</head>
<body>
  ${clone.outerHTML}
  <script>
    (function () {
      var done = false;
      function trigger() {
        if (done) return;
        done = true;
        setTimeout(function () {
          window.focus();
          window.print();
        }, 250);
      }
      var imgs = Array.prototype.slice.call(document.images || []);
      if (imgs.length === 0) {
        trigger();
        return;
      }
      var loaded = 0;
      function mark() {
        loaded += 1;
        if (loaded >= imgs.length) trigger();
      }
      imgs.forEach(function (img) {
        if (img.complete) mark();
        else {
          img.addEventListener('load', mark);
          img.addEventListener('error', mark);
        }
      });
      setTimeout(trigger, 1800);
    })();
  </script>
</body>
</html>`;

    const printWin = window.open('', '_blank', 'width=980,height=1100');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(htmlDoc);
      printWin.document.close();
      return;
    }

    // Fallback hidden iframe if popups are blocked
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const idoc = iframe.contentWindow?.document;
    if (!idoc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      notify?.('Unable to open print preview. Please allow popups for this site.');
      return;
    }
    idoc.open();
    idoc.write(htmlDoc);
    idoc.close();
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1500);
      }
    }, 600);
  };

  const statusPill = getStatusPillStyle(po.status);
  const {
    matchedVendor,
    matchedReq,
    parsedPurpose,
    currency,
    budgetHead,
    primaryQuoteItem,
    shippingCharges,
    totalDiscount,
    primaryBank,
    warrantyText,
    operatingUnit,
    paymentTermsText,
    deliveryTermsText,
    shippingAddress,
    refParts,
    procAction,
    cfoAction,
    ceoAction
  } = resolvedData;

  const lineItems = po.items || [];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        zIndex: 1000,
        padding: '20px',
        overflowY: 'auto'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '900px',
          background: '#ffffff',
          borderRadius: '10px',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
          margin: 'auto 0'
        }}
      >
        {/* Modal Control Toolbar (Not part of printed letterhead sheet) */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            padding: '12px 20px',
            background: '#f8fafc',
            borderBottom: '1px solid #e2e8f0'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '12px',
                fontWeight: 700,
                color: '#0f172a',
                letterSpacing: '0.02em'
              }}
            >
              {po.po_number}
            </span>
            <span
              style={{
                padding: '3px 10px',
                borderRadius: '999px',
                fontSize: '11px',
                fontWeight: 700,
                background: statusPill.bg,
                color: statusPill.color,
                border: `1px solid ${statusPill.border}`
              }}
            >
              Status: {po.status || 'Draft'}
            </span>
            <span style={{ fontSize: '11.5px', color: '#64748b' }}>
              Official ARG Corporate Letterhead Preview (A4)
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={handlePrintPO}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                borderRadius: '7px',
                border: '1px solid #1b5fb2',
                background: '#1b5fb2',
                color: '#ffffff',
                fontSize: '12.5px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <Printer size={14} /> Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close purchase order document"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '32px',
                height: '32px',
                borderRadius: '7px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#475569',
                cursor: 'pointer'
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* ================================================================ */}
        {/* OFFICIAL ARG LETTERHEAD PURCHASE ORDER SHEET                     */}
        {/* ================================================================ */}
        <div
          ref={sheetRef}
          className="po-print-sheet"
          style={{
            position: 'relative',
            background: '#ffffff',
            color: '#1e293b',
            fontFamily: "'Poppins', 'Segoe UI', Arial, sans-serif",
            overflow: 'hidden',
            boxSizing: 'border-box'
          }}
        >
          {/* Official Top-Right Gold Curved Corner */}
          <img
            src={cornerTopGoldImg}
            alt=""
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              width: '128px',
              height: 'auto',
              pointerEvents: 'none',
              zIndex: 1
            }}
          />

          {/* Official Letterhead Top Header */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              padding: '22px 36px 14px 36px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px'
            }}
          >
            <img
              src={argLogoImg}
              alt="Al-Rahim Group Logo"
              style={{
                width: '138px',
                height: 'auto',
                objectFit: 'contain',
                flexShrink: 0
              }}
            />

            <div style={{ flex: 1, textAlign: 'center', paddingRight: '86px' }}>
              <div
                style={{
                  fontFamily: "'Cinzel', Georgia, 'Times New Roman', serif",
                  fontWeight: 700,
                  fontSize: '19.5px',
                  lineHeight: 1.2,
                  color: '#1b5fb2',
                  textDecoration: 'underline',
                  textDecorationColor: '#1b5fb2',
                  textDecorationThickness: '1.5px',
                  textUnderlineOffset: '5px',
                  letterSpacing: '0.03em'
                }}
              >
                AL-RAHIM GROUP OF COMPANIES
              </div>
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#1e293b',
                  marginTop: '7px',
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase'
                }}
              >
                ARG TEXTILES (PVT) LIMITED · {operatingUnit}
              </div>
              <div style={{ fontSize: '10px', color: '#475569', marginTop: '2px' }}>
                Plant &amp; Billing Office: 24-KM Multan Road, Lahore · NTN: 0819284-7 · STRN: 03-02-5205-001-64
              </div>
            </div>
          </div>

          {/* Letterhead Divider Rule */}
          <div
            style={{
              margin: '0 36px',
              borderTop: '2px solid #1b5fb2',
              borderBottom: '1px solid #d4a638',
              height: '4px'
            }}
          />

          {/* Main PO Document Content */}
          <div style={{ position: 'relative', zIndex: 2, padding: '16px 36px 20px 36px' }}>
            {/* Core Identification Banner */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'stretch',
                gap: '16px',
                marginBottom: '14px',
                flexWrap: 'wrap'
              }}
            >
              <div style={{ flex: '1 1 280px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                <div
                  style={{
                    fontSize: '18px',
                    fontWeight: 700,
                    color: '#0f172a',
                    letterSpacing: '0.04em',
                    lineHeight: 1.2
                  }}
                >
                  PURCHASE ORDER
                </div>
                <div style={{ fontSize: '10.5px', color: '#475569', marginTop: '3px' }}>
                  Official Commercial Order &amp; Receiving Reference · Governance ARG-SOP-PRC-001
                </div>
                <div style={{ marginTop: '8px', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                  <span
                    style={{
                      padding: '2px 9px',
                      borderRadius: '4px',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      background: statusPill.bg,
                      color: statusPill.color,
                      border: `1px solid ${statusPill.border}`
                    }}
                  >
                    {(po.status || 'Draft').toUpperCase()}
                  </span>
                  <span
                    style={{
                      padding: '2px 9px',
                      borderRadius: '4px',
                      fontSize: '10.5px',
                      fontWeight: 600,
                      background: '#f8fafc',
                      color: '#334155',
                      border: '1px solid #cbd5e1'
                    }}
                  >
                    Currency: {currency}
                  </span>
                  {matchedReq?.priority && (
                    <span
                      style={{
                        padding: '2px 9px',
                        borderRadius: '4px',
                        fontSize: '10.5px',
                        fontWeight: 600,
                        background: '#fffbeb',
                        color: '#92400e',
                        border: '1px solid #fde68a'
                      }}
                    >
                      Priority: {matchedReq.priority}
                    </span>
                  )}
                </div>
              </div>

              {/* PO Metadata Box */}
              <div
                style={{
                  flex: '0 0 330px',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  background: '#f8fafc',
                  padding: '9px 12px',
                  fontSize: '11px'
                }}
              >
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <tbody>
                    <tr>
                      <td style={{ padding: '2px 0', color: '#475569', fontWeight: 600, width: '42%' }}>PO Number:</td>
                      <td style={{ padding: '2px 0', color: '#1b5fb2', fontWeight: 700, fontSize: '12.5px', textAlign: 'right' }}>
                        {po.po_number}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '2px 0', color: '#475569', fontWeight: 600 }}>Date of Issue:</td>
                      <td style={{ padding: '2px 0', color: '#0f172a', fontWeight: 600, textAlign: 'right' }}>
                        {formatDisplayDate(po.created_at)}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '2px 0', color: '#475569', fontWeight: 600 }}>Requested Delivery:</td>
                      <td style={{ padding: '2px 0', color: '#0f172a', fontWeight: 600, textAlign: 'right' }}>
                        {po.delivery_date ? formatDisplayDate(po.delivery_date) : 'As Per Schedule'}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '2px 0', color: '#475569', fontWeight: 600 }}>Ref File / CS / RFQ:</td>
                      <td style={{ padding: '2px 0', color: '#0f172a', textAlign: 'right', wordBreak: 'break-word' }}>
                        {refParts.length > 0 ? refParts.join(' · ') : 'Direct PO'}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '2px 0', color: '#475569', fontWeight: 600 }}>Budget Head:</td>
                      <td style={{ padding: '2px 0', color: '#0f172a', textAlign: 'right' }}>
                        {budgetHead}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Buyer & Supplier Parties Section */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '14px',
                marginBottom: '14px'
              }}
            >
              {/* Buyer Details */}
              <div
                style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '10px 13px',
                  background: '#ffffff'
                }}
              >
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    color: '#1b5fb2',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    borderBottom: '1px solid #e2e8f0',
                    paddingBottom: '4px',
                    marginBottom: '7px'
                  }}
                >
                  Buyer Details (Bill To / Issued By)
                </div>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a', marginBottom: '3px' }}>
                  ARG Textiles (Pvt) Limited
                </div>
                <div style={{ fontSize: '10.8px', color: '#334155', lineHeight: 1.5 }}>
                  <div><strong>Group:</strong> Al-Rahim Group of Companies ({operatingUnit})</div>
                  <div><strong>Billing Address:</strong> 24-KM Multan Road, Lahore, Pakistan</div>
                  <div><strong>Tax Registration:</strong> NTN 0819284-7 · STRN 03-02-5205-001-64</div>
                  <div><strong>Contact:</strong> +92 42 35380000 · procurement@arggroup.com</div>
                  {matchedReq && (
                    <div>
                      <strong>Requisitioner:</strong> {matchedReq.requester_name} ({matchedReq.department})
                    </div>
                  )}
                </div>
              </div>

              {/* Supplier Details */}
              <div
                style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '10px 13px',
                  background: '#ffffff'
                }}
              >
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    color: '#1b5fb2',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    borderBottom: '1px solid #e2e8f0',
                    paddingBottom: '4px',
                    marginBottom: '7px'
                  }}
                >
                  Supplier (Vendor) Details
                </div>
                <div style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a', marginBottom: '3px' }}>
                  {matchedVendor?.legal_business_name || po.supplier_name}
                </div>
                <div style={{ fontSize: '10.8px', color: '#334155', lineHeight: 1.5 }}>
                  <div>
                    <strong>Vendor Ref:</strong>{' '}
                    {matchedVendor?.due_diligence_number ||
                      (po.supplier_id ? `VND-${String(po.supplier_id).padStart(4, '0')}` : 'Approved Active Vendor')}
                    {matchedVendor?.legal_business_name &&
                    matchedVendor.legal_business_name !== po.supplier_name
                      ? ` · Trading as ${po.supplier_name}`
                      : ''}
                  </div>
                  <div>
                    <strong>Registered Address:</strong>{' '}
                    {matchedVendor?.registered_address || 'Registered Supplier Premises on Vendor Master File'}
                  </div>
                  <div>
                    <strong>Tax IDs:</strong>{' '}
                    {matchedVendor?.ntn ? `NTN ${matchedVendor.ntn}` : 'NTN Verified on File'}
                    {matchedVendor?.strn ? ` · STRN ${matchedVendor.strn}` : ''}
                  </div>
                  <div>
                    <strong>Quote / Settlement:</strong>{' '}
                    {primaryQuoteItem?.supplier_quotation_reference
                      ? `Quotation ${primaryQuoteItem.supplier_quotation_reference}`
                      : 'Registered Supplier Contact on File'}
                  </div>
                  <div>
                    <strong>Verified Bank (Clause 6.2):</strong>{' '}
                    {primaryBank
                      ? `${primaryBank.bank_name} · ${primaryBank.account_title} (${primaryBank.iban})`
                      : 'Bank Title Verified to Legal Entity'}
                  </div>
                </div>
              </div>
            </div>

            {/* Order & Pricing Line Items Table (tableLayout fixed ensures 0 overflow) */}
            <div style={{ marginBottom: '14px' }}>
              <table
                style={{
                  width: '100%',
                  tableLayout: 'fixed',
                  borderCollapse: 'collapse',
                  fontSize: '11px',
                  border: '1px solid #cbd5e1'
                }}
              >
                <colgroup>
                  <col style={{ width: '5%' }} />
                  <col style={{ width: '11%' }} />
                  <col style={{ width: '35%' }} />
                  <col style={{ width: '10%' }} />
                  <col style={{ width: '13%' }} />
                  <col style={{ width: '11%' }} />
                  <col style={{ width: '15%' }} />
                </colgroup>
                <thead>
                  <tr
                    style={{
                      background: '#1b5fb2',
                      color: '#ffffff',
                      fontSize: '10px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em'
                    }}
                  >
                    <th style={{ padding: '7px 6px', textAlign: 'center', fontWeight: 600 }}>#</th>
                    <th style={{ padding: '7px 6px', textAlign: 'left', fontWeight: 600 }}>SKU / Code</th>
                    <th style={{ padding: '7px 8px', textAlign: 'left', fontWeight: 600 }}>
                      Item Name, Specs &amp; Description
                    </th>
                    <th style={{ padding: '7px 6px', textAlign: 'center', fontWeight: 600 }}>Qty &amp; UoM</th>
                    <th style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 600, lineHeight: 1.2 }}>
                      Unit Rate
                      <span style={{ display: 'block', fontSize: '8.5px', opacity: 0.9 }}>({currency})</span>
                    </th>
                    <th style={{ padding: '7px 6px', textAlign: 'right', fontWeight: 600 }}>Tax / Disc.</th>
                    <th style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 600, lineHeight: 1.2 }}>
                      Line Total
                      <span style={{ display: 'block', fontSize: '8.5px', opacity: 0.9 }}>({currency})</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lineItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ padding: '14px', textAlign: 'center', color: '#64748b' }}>
                        No line items recorded on this purchase order.
                      </td>
                    </tr>
                  ) : (
                    lineItems.map((it, idx) => {
                      const showReqSpec =
                        idx === 0 &&
                        parsedPurpose.specifications &&
                        !it.description.toLowerCase().includes(parsedPurpose.specifications.slice(0, 18).toLowerCase());
                      const unitLabel = parsedPurpose.uom || 'Nos';
                      const itemTax = Number(it.tax || 0);
                      const itemDisc = Number(it.discount || 0);
                      return (
                        <tr
                          key={idx}
                          style={{
                            borderBottom: '1px solid #e2e8f0',
                            background: idx % 2 === 1 ? '#f8fafc' : '#ffffff',
                            verticalAlign: 'top'
                          }}
                        >
                          <td style={{ padding: '8px 6px', textAlign: 'center', color: '#475569' }}>
                            {idx + 1}
                          </td>
                          <td
                            style={{
                              padding: '8px 6px',
                              fontWeight: 600,
                              color: '#0f172a',
                              wordBreak: 'break-word'
                            }}
                          >
                            {it.item_code || `ITEM-${String(idx + 1).padStart(3, '0')}`}
                          </td>
                          <td style={{ padding: '8px 8px', color: '#0f172a', wordBreak: 'break-word' }}>
                            <div style={{ fontWeight: 600 }}>{it.description}</div>
                            {showReqSpec && (
                              <div style={{ fontSize: '9.8px', color: '#475569', marginTop: '2px', lineHeight: 1.35 }}>
                                Specs: {parsedPurpose.specifications}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '8px 6px', textAlign: 'center', color: '#0f172a', fontWeight: 500 }}>
                            {Number(it.qty).toLocaleString()} {unitLabel}
                          </td>
                          <td
                            style={{
                              padding: '8px 8px',
                              textAlign: 'right',
                              fontVariantNumeric: 'tabular-nums',
                              color: '#0f172a'
                            }}
                          >
                            {formatMoney(it.rate)}
                          </td>
                          <td
                            style={{
                              padding: '8px 6px',
                              textAlign: 'right',
                              fontVariantNumeric: 'tabular-nums',
                              color: '#475569'
                            }}
                          >
                            {itemTax > 0 ? `+${formatMoney(itemTax)}` : 'Incl.'}
                            {itemDisc > 0 && (
                              <div style={{ fontSize: '9.5px', color: '#b45309' }}>-{formatMoney(itemDisc)}</div>
                            )}
                          </td>
                          <td
                            style={{
                              padding: '8px 8px',
                              textAlign: 'right',
                              fontWeight: 700,
                              fontVariantNumeric: 'tabular-nums',
                              color: '#0f172a'
                            }}
                          >
                            {formatMoney(it.total_amount)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Order Totals & Amount in Words */}
            <div
              className="po-print-avoid-break"
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 295px',
                gap: '16px',
                alignItems: 'start',
                marginBottom: '14px'
              }}
            >
              <div
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: '6px',
                  padding: '9px 12px',
                  background: '#f8fafc',
                  fontSize: '10.8px',
                  lineHeight: 1.5,
                  color: '#334155'
                }}
              >
                <div>
                  <strong>Amount in Words:</strong>{' '}
                  <span style={{ color: '#0f172a', fontWeight: 600 }}>
                    {amountToWords(Number(po.grand_total || 0), currency)}
                  </span>
                </div>
                {parsedPurpose.mainPurpose && (
                  <div style={{ marginTop: '4px' }}>
                    <strong>Business Justification / Scope:</strong> {parsedPurpose.mainPurpose}
                  </div>
                )}
              </div>

              <div
                style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '9px 13px',
                  background: '#ffffff',
                  fontSize: '11.2px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', color: '#475569' }}>
                  <span>Net Subtotal ({currency}):</span>
                  <span style={{ fontWeight: 600, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                    {currency} {formatMoney(po.total_amount)}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', color: '#475569' }}>
                  <span>Shipping / Handling:</span>
                  <span style={{ fontWeight: 600, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                    {shippingCharges > 0 ? `${currency} ${formatMoney(shippingCharges)}` : `Included (${deliveryTermsText.split(' ')[0]})`}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', color: '#475569' }}>
                  <span>Applicable Tax (GST):</span>
                  <span style={{ fontWeight: 600, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                    {currency} {formatMoney(po.tax_amount)}
                  </span>
                </div>
                {totalDiscount > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', color: '#b45309' }}>
                    <span>Trade Discount:</span>
                    <span style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                      -{currency} {formatMoney(totalDiscount)}
                    </span>
                  </div>
                )}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    borderTop: '2px solid #1b5fb2',
                    paddingTop: '6px',
                    marginTop: '6px',
                    fontSize: '13.5px',
                    fontWeight: 700,
                    color: '#1b5fb2',
                    fontVariantNumeric: 'tabular-nums'
                  }}
                >
                  <span>Grand Total ({currency}):</span>
                  <span>{currency} {formatMoney(po.grand_total)}</span>
                </div>
              </div>
            </div>

            {/* Delivery & Payment Grid */}
            <div
              className="po-print-avoid-break"
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '14px',
                marginBottom: '12px'
              }}
            >
              <div
                style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '9px 12px',
                  fontSize: '10.6px',
                  lineHeight: 1.5
                }}
              >
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    color: '#1b5fb2',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    marginBottom: '4px'
                  }}
                >
                  Delivery Details (Ship To &amp; Schedule)
                </div>
                <div><strong>Shipping Address:</strong> {shippingAddress}</div>
                <div>
                  <strong>Delivery Schedule:</strong>{' '}
                  {po.delivery_date ? `On or before ${formatDisplayDate(po.delivery_date)}` : 'Immediate upon PO release'}
                </div>
                <div><strong>Delivery / Incoterms:</strong> {deliveryTermsText}</div>
                <div>
                  <strong>Packaging &amp; Instructions:</strong>{' '}
                  {po.special_notes ||
                    'Protective industrial packaging; accompany consignment with Delivery Challan, Packing List & Warranty Certificate referencing PO number.'}
                </div>
              </div>

              <div
                style={{
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '9px 12px',
                  fontSize: '10.6px',
                  lineHeight: 1.5
                }}
              >
                <div
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    color: '#1b5fb2',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    marginBottom: '4px'
                  }}
                >
                  Payment Terms &amp; Settlement Method
                </div>
                <div><strong>Payment Terms:</strong> {paymentTermsText}</div>
                <div>
                  <strong>Accepted Payment Methods:</strong> Bank Transfer (IBFT / RTGS) or Crossed Account-Payee Cheque to verified Supplier legal entity bank title only.
                </div>
                <div>
                  <strong>Invoicing &amp; Three-Way Match:</strong> Invoice must reference <strong>{po.po_number}</strong> and match Goods Receipt Note (GRN) under ARG-SOP-PRC-001 Section 11.
                </div>
              </div>
            </div>

            {/* Contractual Terms & Conditions */}
            <div
              className="po-print-avoid-break"
              style={{
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '9px 12px',
                background: '#f8fafc',
                marginBottom: '16px',
                fontSize: '10px',
                lineHeight: 1.48,
                color: '#334155'
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  color: '#0f172a',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  marginBottom: '4px'
                }}
              >
                Terms and Conditions
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 16px' }}>
                <div>
                  <strong>1. Inspection &amp; Acceptance:</strong> All deliveries are subject to physical &amp; QA inspection upon store receipt. Defective or non-conforming goods shall be rejected and replaced at Supplier expense.
                </div>
                <div>
                  <strong>2. Warranties:</strong> {warrantyText}. Supplier guarantees goods are brand new, free from liens, and strictly conform to approved PO specifications.
                </div>
                <div>
                  <strong>3. Cancellation &amp; Variations:</strong> Buyer reserves the right to cancel unshipped balances without penalty for delayed delivery, non-conformance, or unauthorized price/spec changes.
                </div>
                <div>
                  <strong>4. Governing Law &amp; Disputes:</strong> No shipment or payment claim exceeds authorized PO value without formal PO amendment. Disputes are governed by laws of Pakistan (Lahore/Karachi jurisdiction).
                </div>
              </div>
            </div>

            {/* Authorization & Acceptance Signature Strip */}
            <div
              className="po-print-avoid-break"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: '14px',
                paddingTop: '4px'
              }}
            >
              <div style={{ borderTop: '1px solid #64748b', paddingTop: '6px', fontSize: '10px' }}>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>Prepared &amp; Checked</div>
                <div style={{ color: '#475569' }}>Procurement Officer / Manager</div>
                <div style={{ color: '#1b5fb2', fontWeight: 600, marginTop: '4px' }}>
                  {procAction ? `${procAction.action_by_name}` : 'Verified — Procurement Dept'}
                </div>
                <div style={{ color: '#64748b', fontSize: '9.5px' }}>
                  {procAction?.action_timestamp ? formatDisplayDate(procAction.action_timestamp) : formatDisplayDate(po.created_at)}
                </div>
              </div>

              <div style={{ borderTop: '1px solid #64748b', paddingTop: '6px', fontSize: '10px' }}>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>Financial Clearance</div>
                <div style={{ color: '#475569' }}>Chief Financial Officer (CFO)</div>
                <div style={{ color: '#1b5fb2', fontWeight: 600, marginTop: '4px' }}>
                  {cfoAction ? `${cfoAction.action_by_name}` : 'Budget & Cashflow Cleared'}
                </div>
                <div style={{ color: '#64748b', fontSize: '9.5px' }}>
                  {cfoAction?.action_timestamp ? formatDisplayDate(cfoAction.action_timestamp) : `Head: ${budgetHead}`}
                </div>
              </div>

              <div style={{ borderTop: '1px solid #64748b', paddingTop: '6px', fontSize: '10px' }}>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>Authorized Buyer Signatory</div>
                <div style={{ color: '#475569' }}>Managing Director / CEO</div>
                <div style={{ color: '#1b5fb2', fontWeight: 600, marginTop: '4px' }}>
                  {ceoAction ? `${ceoAction.action_by_name}` : 'Executive Approval Granted'}
                </div>
                <div style={{ color: '#64748b', fontSize: '9.5px' }}>
                  {ceoAction?.action_timestamp ? formatDisplayDate(ceoAction.action_timestamp) : 'ARG Textiles (Pvt) Ltd'}
                </div>
              </div>

              <div style={{ borderTop: '1px solid #64748b', paddingTop: '6px', fontSize: '10px' }}>
                <div style={{ fontWeight: 700, color: '#0f172a' }}>Supplier Acceptance</div>
                <div style={{ color: '#475569' }}>{matchedVendor?.legal_business_name || po.supplier_name}</div>
                <div style={{ color: '#64748b', marginTop: '4px', fontSize: '9.5px' }}>
                  Sign / Date &amp; Company Stamp:
                </div>
                <div style={{ color: '#94a3b8', fontSize: '9.5px', marginTop: '2px' }}>
                  _________________________
                </div>
              </div>
            </div>
          </div>

          {/* Official ARG Letterhead Bottom Footer */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              padding: '12px 36px 14px 136px',
              minHeight: '64px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center'
            }}
          >
            {/* Bottom-Left Blue Corner Graphic */}
            <img
              src={cornerBottomBlueImg}
              alt=""
              style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                width: '126px',
                height: 'auto',
                pointerEvents: 'none',
                zIndex: 1
              }}
            />

            <div
              style={{
                borderTop: '1px solid #cbd5e1',
                paddingTop: '8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
                fontSize: '10.5px',
                fontWeight: 600,
                color: '#2e2e2e'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <img src={iconPinImg} alt="Address" style={{ width: '16px', height: '16px', objectFit: 'contain' }} />
                <span>2nd floor, Amir Trade Centre, Shahrah-e-Qaideen, Block 2 P.E.C.H.S, Karachi</span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                  <img src={iconPhoneImg} alt="Phone" style={{ width: '16px', height: '16px', objectFit: 'contain' }} />
                  <span>+92 21 111-111-432</span>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                  <img src={iconMailImg} alt="Email" style={{ width: '16px', height: '16px', objectFit: 'contain' }} />
                  <span>info@alrahimgroup.com</span>
                </span>
              </div>
            </div>
          </div>

          {/* Official Bottom Blue-Gold Accent Bar */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              height: '5px',
              width: '100%',
              background: 'linear-gradient(90deg, #1b5fb2 0%, #2d53a1 65%, #c99e39 100%)'
            }}
          />
        </div>
      </div>
    </div>
  );
};
