import React, { useRef } from 'react';
import { Printer, X } from 'lucide-react';
import argLogoImg from '../assets/letterhead/arg-logo.png';
import cornerTopGoldImg from '../assets/letterhead/corner-top-gold.png';
import cornerBottomBlueImg from '../assets/letterhead/corner-bottom-blue.png';
import iconPinImg from '../assets/letterhead/icon-pin.png';
import iconPhoneImg from '../assets/letterhead/icon-phone.png';
import iconMailImg from '../assets/letterhead/icon-mail.png';

export const OFFICIAL_COMPANY_HEADING = 'AL-RAHIM GROUP OF COMPANIES';
export const OFFICIAL_COMPANY_NAME = 'Al-Rahim Group of Companies';
export const OFFICIAL_COMPANY_ADDRESS =
  '2nd floor, Amir Trade Centre, Shahrah-e-Qaideen, Block 2 P.E.C.H.S, Karachi';
export const OFFICIAL_COMPANY_PHONE = '+92 21 111-111-432';
export const OFFICIAL_COMPANY_EMAIL = 'info@alrahimgroup.com';

export interface OfficialLetterheadSheetProps {
  children: React.ReactNode;
  sheetRef?: React.RefObject<HTMLDivElement>;
  documentTitle?: string;
  documentSubtitle?: string;
  referenceLabel?: string;
  referenceValue?: string;
  dateLabel?: string;
  dateValue?: string;
  contentPadding?: string;
  className?: string;
}

function resolveAbsoluteUrl(src: string): string {
  try {
    return new URL(src, window.location.href).href;
  } catch {
    return src;
  }
}

function getLetterheadBaseCss(landscape = false, extraCss = ''): string {
  const pageSize = landscape ? 'A4 landscape' : 'A4 portrait';
  return `
    @page {
      size: ${pageSize};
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
    .official-letterhead-sheet,
    .po-print-sheet {
      width: 100% !important;
      max-width: none !important;
      box-shadow: none !important;
      border-radius: 0 !important;
      border: 1px solid #cbd5e1 !important;
    }
    .official-letterhead-sheet table,
    .po-print-sheet table {
      width: 100% !important;
      min-width: 0 !important;
      border-collapse: collapse;
    }
    .official-letterhead-sheet th,
    .official-letterhead-sheet td,
    .po-print-sheet th,
    .po-print-sheet td {
      white-space: normal !important;
      overflow-wrap: break-word;
      word-break: break-word;
      height: auto !important;
      vertical-align: top;
    }
    .official-letterhead-sheet tr,
    .official-print-avoid-break,
    .po-print-sheet tr,
    .po-print-avoid-break {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .no-print {
      display: none !important;
    }
    ${extraCss}
  `;
}

function buildPrintDocumentShell(title: string, bodyContent: string, cssText: string): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>${cssText}</style>
</head>
<body>
  ${bodyContent}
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
  <\/script>
</body>
</html>`;
}

function dispatchHtmlToPrinter(htmlDoc: string, onBlocked?: (msg: string) => void): void {
  const printWin = window.open('', '_blank', 'width=1020,height=1100');
  if (printWin) {
    printWin.document.open();
    printWin.document.write(htmlDoc);
    printWin.document.close();
    return;
  }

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
    onBlocked?.('Unable to open print preview. Please allow pop-ups for this site.');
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
}

/**
 * Clones a rendered OfficialLetterheadSheet DOM element and prints it cleanly on A4
 * with absolute asset URLs, Cinzel/Poppins fonts, and background graphics preserved.
 */
export function printOfficialSheetElement(
  sheetEl: HTMLElement | null,
  options: {
    title: string;
    landscape?: boolean;
    extraCss?: string;
    onError?: (msg: string) => void;
  }
): void {
  if (!sheetEl) return;
  const clone = sheetEl.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.no-print').forEach((node) => node.remove());
  clone.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src');
    if (src) {
      img.setAttribute('src', resolveAbsoluteUrl(src));
    }
  });

  const htmlDoc = buildPrintDocumentShell(
    options.title,
    clone.outerHTML,
    getLetterheadBaseCss(options.landscape, options.extraCss || '')
  );
  dispatchHtmlToPrinter(htmlDoc, options.onError);
}

/**
 * Wraps generated HTML content (such as table exports or standalone slips) inside
 * the official Al-Rahim Group of Companies letterhead and triggers print/PDF export.
 */
export function openOfficialHtmlPrintWindow(options: {
  title: string;
  documentHeading?: string;
  documentSubtitle?: string;
  documentMetaLines?: string[];
  bodyHtml: string;
  landscape?: boolean;
  extraCss?: string;
  onBlocked?: (msg: string) => void;
}): void {
  const logoUrl = resolveAbsoluteUrl(argLogoImg);
  const topGoldUrl = resolveAbsoluteUrl(cornerTopGoldImg);
  const bottomBlueUrl = resolveAbsoluteUrl(cornerBottomBlueImg);
  const pinUrl = resolveAbsoluteUrl(iconPinImg);
  const phoneUrl = resolveAbsoluteUrl(iconPhoneImg);
  const mailUrl = resolveAbsoluteUrl(iconMailImg);

  const metaHtml =
    options.documentMetaLines && options.documentMetaLines.length > 0
      ? `<div style="text-align:right;font-size:10.5px;color:#475569;line-height:1.45;">
           ${options.documentMetaLines.map((line) => `<div>${line}</div>`).join('')}
         </div>`
      : '';

  const titleBannerHtml = options.documentHeading
    ? `<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid #e2e8f0;">
         <div>
           <div style="font-size:16px;font-weight:700;color:#0f172a;letter-spacing:0.03em;text-transform:uppercase;">
             ${options.documentHeading}
           </div>
           ${
             options.documentSubtitle
               ? `<div style="font-size:11px;color:#475569;margin-top:2px;">${options.documentSubtitle}</div>`
               : ''
           }
         </div>
         ${metaHtml}
       </div>`
    : '';

  const wrappedHtml = `
    <div class="official-letterhead-sheet" style="position:relative;background:#ffffff;color:#1e293b;font-family:'Poppins','Segoe UI',Arial,sans-serif;overflow:hidden;">
      <img src="${topGoldUrl}" alt="" style="position:absolute;top:0;right:0;width:128px;height:auto;pointer-events:none;z-index:1;" />
      <div style="position:relative;z-index:2;padding:20px 36px 12px 36px;display:flex;align-items:center;justify-content:space-between;gap:16px;">
        <img src="${logoUrl}" alt="Al-Rahim Group Logo" style="width:132px;height:auto;object-fit:contain;flex-shrink:0;" />
        <div style="flex:1;text-align:center;padding-right:86px;">
          <div style="font-family:'Cinzel',Georgia,'Times New Roman',serif;font-weight:700;font-size:21px;line-height:1.25;color:#1b5fb2;text-decoration:underline;text-decoration-color:#1b5fb2;text-decoration-thickness:1.5px;text-underline-offset:5px;letter-spacing:0.03em;">
            ${OFFICIAL_COMPANY_HEADING}
          </div>
        </div>
      </div>
      <div style="margin:0 36px;border-top:2px solid #1b5fb2;border-bottom:1px solid #d4a638;height:4px;"></div>

      <div style="position:relative;z-index:2;padding:16px 36px 20px 36px;">
        ${titleBannerHtml}
        ${options.bodyHtml}
      </div>

      <div style="position:relative;z-index:2;padding:12px 36px 14px 136px;min-height:64px;display:flex;flex-direction:column;justify-content:center;">
        <img src="${bottomBlueUrl}" alt="" style="position:absolute;bottom:0;left:0;width:126px;height:auto;pointer-events:none;z-index:1;" />
        <div style="border-top:1px solid #cbd5e1;padding-top:8px;display:flex;flex-direction:column;gap:4px;font-size:10.5px;font-weight:600;color:#2e2e2e;">
          <div style="display:flex;align-items:center;gap:8px;">
            <img src="${pinUrl}" alt="Address" style="width:16px;height:16px;object-fit:contain;" />
            <span>${OFFICIAL_COMPANY_ADDRESS}</span>
          </div>
          <div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;">
            <span style="display:inline-flex;align-items:center;gap:7px;">
              <img src="${phoneUrl}" alt="Phone" style="width:16px;height:16px;object-fit:contain;" />
              <span>${OFFICIAL_COMPANY_PHONE}</span>
            </span>
            <span style="display:inline-flex;align-items:center;gap:7px;">
              <img src="${mailUrl}" alt="Email" style="width:16px;height:16px;object-fit:contain;" />
              <span>${OFFICIAL_COMPANY_EMAIL}</span>
            </span>
          </div>
        </div>
      </div>
      <div style="position:relative;z-index:2;height:5px;width:100%;background:linear-gradient(90deg,#1b5fb2 0%,#2d53a1 65%,#c99e39 100%);"></div>
    </div>
  `;

  const htmlDoc = buildPrintDocumentShell(
    options.title,
    wrappedHtml,
    getLetterheadBaseCss(options.landscape, options.extraCss || '')
  );
  dispatchHtmlToPrinter(htmlDoc, options.onBlocked);
}

/**
 * Reusable printable stationery sheet implementing the official Al-Rahim Group of Companies letterhead.
 */
export const OfficialLetterheadSheet: React.FC<OfficialLetterheadSheetProps> = ({
  children,
  sheetRef,
  documentTitle,
  documentSubtitle,
  referenceLabel = 'Reference #',
  referenceValue,
  dateLabel = 'Date',
  dateValue,
  contentPadding = '16px 36px 20px 36px',
  className = ''
}) => {
  return (
    <div
      ref={sheetRef}
      className={`official-letterhead-sheet po-print-sheet ${className}`.trim()}
      style={{
        position: 'relative',
        background: '#ffffff',
        color: '#1e293b',
        fontFamily: "'Poppins', 'Segoe UI', Arial, sans-serif",
        overflow: 'hidden',
        boxSizing: 'border-box'
      }}
    >
      {/* Top-Right Gold Curved Corner */}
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

      {/* Top Official Letterhead Header */}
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
              fontSize: '21px',
              lineHeight: 1.25,
              color: '#1b5fb2',
              textDecoration: 'underline',
              textDecorationColor: '#1b5fb2',
              textDecorationThickness: '1.5px',
              textUnderlineOffset: '5px',
              letterSpacing: '0.03em'
            }}
          >
            {OFFICIAL_COMPANY_HEADING}
          </div>
        </div>
      </div>

      {/* Double Brand Rule */}
      <div
        style={{
          margin: '0 36px',
          borderTop: '2px solid #1b5fb2',
          borderBottom: '1px solid #d4a638',
          height: '4px'
        }}
      />

      {/* Document Body */}
      <div style={{ position: 'relative', zIndex: 2, padding: contentPadding }}>
        {documentTitle && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              gap: '16px',
              marginBottom: '14px',
              paddingBottom: '10px',
              borderBottom: '1px solid #cbd5e1',
              flexWrap: 'wrap'
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '16.5px',
                  fontWeight: 700,
                  color: '#0f172a',
                  letterSpacing: '0.03em',
                  textTransform: 'uppercase'
                }}
              >
                {documentTitle}
              </div>
              {documentSubtitle && (
                <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>
                  {documentSubtitle}
                </div>
              )}
            </div>

            {(referenceValue || dateValue) && (
              <div style={{ textAlign: 'right', fontSize: '11px', lineHeight: 1.45 }}>
                {referenceValue && (
                  <div style={{ fontWeight: 700, color: '#1b5fb2', fontSize: '13px' }}>
                    {referenceLabel ? `${referenceLabel}: ` : ''}{referenceValue}
                  </div>
                )}
                {dateValue && (
                  <div style={{ color: '#475569' }}>
                    <strong>{dateLabel}:</strong> {dateValue}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {children}
      </div>

      {/* Official Letterhead Bottom Footer */}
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
            <span>{OFFICIAL_COMPANY_ADDRESS}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
              <img src={iconPhoneImg} alt="Phone" style={{ width: '16px', height: '16px', objectFit: 'contain' }} />
              <span>{OFFICIAL_COMPANY_PHONE}</span>
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
              <img src={iconMailImg} alt="Email" style={{ width: '16px', height: '16px', objectFit: 'contain' }} />
              <span>{OFFICIAL_COMPANY_EMAIL}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Brand Gradient Accent */}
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
  );
};

export interface PrintableLetterheadModalProps {
  title: string;
  badgeText?: string;
  printButtonLabel?: string;
  landscape?: boolean;
  maxWidth?: number;
  documentTitle?: string;
  documentSubtitle?: string;
  referenceLabel?: string;
  referenceValue?: string;
  dateLabel?: string;
  dateValue?: string;
  extraToolbarActions?: React.ReactNode;
  extraCss?: string;
  onClose: () => void;
  notify?: (msg: string) => void;
  children: React.ReactNode;
}

/**
 * Full-screen modal viewer with toolbar + Official Al-Rahim Group letterhead A4 sheet.
 */
export const PrintableLetterheadModal: React.FC<PrintableLetterheadModalProps> = ({
  title,
  badgeText,
  printButtonLabel = 'Print / Save PDF',
  landscape = false,
  maxWidth = 900,
  documentTitle,
  documentSubtitle,
  referenceLabel,
  referenceValue,
  dateLabel,
  dateValue,
  extraToolbarActions,
  extraCss,
  onClose,
  notify,
  children
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);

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
        zIndex: 10000,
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
          maxWidth: `${maxWidth}px`,
          background: '#ffffff',
          borderRadius: '10px',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
          margin: 'auto 0'
        }}
      >
        {/* Top Modal Control Toolbar */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            padding: '12px 20px',
            background: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            flexWrap: 'wrap'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a' }}>{title}</span>
            {badgeText && (
              <span
                style={{
                  padding: '3px 10px',
                  borderRadius: '999px',
                  fontSize: '11px',
                  fontWeight: 700,
                  background: '#eff6ff',
                  color: '#1b5fb2',
                  border: '1px solid #bfdbfe'
                }}
              >
                {badgeText}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {extraToolbarActions}
            <button
              type="button"
              onClick={() =>
                printOfficialSheetElement(sheetRef.current, {
                  title: `${title} | ${OFFICIAL_COMPANY_NAME}`,
                  landscape,
                  extraCss,
                  onError: notify
                })
              }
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
              <Printer size={14} /> {printButtonLabel}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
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

        <OfficialLetterheadSheet
          sheetRef={sheetRef}
          documentTitle={documentTitle}
          documentSubtitle={documentSubtitle}
          referenceLabel={referenceLabel}
          referenceValue={referenceValue}
          dateLabel={dateLabel}
          dateValue={dateValue}
        >
          {children}
        </OfficialLetterheadSheet>
      </div>
    </div>
  );
};
