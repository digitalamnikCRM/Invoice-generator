const fs = require('node:fs');
const path = require('node:path');
const { paiseToRupees } = require('./money');
const { getUploadsDir } = require('../db');

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fileToDataUri(filePath) {
  if (!filePath) return '';
  try {
    const resolved = path.isAbsolute(filePath) ? filePath : path.join(getUploadsDir(), path.basename(filePath));
    if (!fs.existsSync(resolved)) return '';
    const ext = path.extname(resolved).toLowerCase();
    const mime =
      ext === '.png'
        ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.svg'
        ? 'image/svg+xml'
        : ext === '.webp'
        ? 'image/webp'
        : 'application/octet-stream';
    const b64 = fs.readFileSync(resolved).toString('base64');
    return `data:${mime};base64,${b64}`;
  } catch {
    return '';
  }
}

function formatDDMMYYYY(dateStr) {
  if (!dateStr) return '-';
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

function formatSlashAmount(paise) {
  const num = paiseToRupees(paise);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num);
  return `${formatted}/-`;
}

function formatSlashAmountSpaced(paise) {
  const num = paiseToRupees(paise);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num);
  return `${formatted} /-`;
}

function getShortMonth(invoice) {
  if (invoice.month_label) {
    return String(invoice.month_label).trim().slice(0, 3).toUpperCase();
  }
  if (invoice.invoice_date) {
    const [y, m, d] = String(invoice.invoice_date).split('-').map(Number);
    if (y && m && d) {
      const dt = new Date(Date.UTC(y, m - 1, d));
      return dt.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase();
    }
  }
  return '-';
}

function renderInvoiceHtml(invoice, settings) {
  const theme = /^#[0-9A-Fa-f]{6}$/.test(settings.invoice_theme_color || '')
    ? settings.invoice_theme_color
    : '#5B4D3F';
  const tanAccent = '#C4B09A';

  const logoUri =
    settings.logo_data ||
    fileToDataUri(settings.logo_path) ||
    fileToDataUri(path.join(__dirname, '..', 'assets', 'digital_amnik_logo.png')) ||
    fileToDataUri(path.join(getUploadsDir(), 'digital_amnik_logo.png'));

  const sigUri = settings.signature_data || fileToDataUri(settings.signature_path);
  const bniUri =
    fileToDataUri(path.join(__dirname, '..', 'assets', 'bni_badge.png')) ||
    fileToDataUri(path.join(getUploadsDir(), 'bni_badge.png'));

  const prefix = settings.invoice_prefix !== undefined ? String(settings.invoice_prefix) : 'DA\\26-27\\';
  const invNumberLabel =
    invoice.invoice_number !== null && invoice.invoice_number !== undefined
      ? `${prefix}${invoice.invoice_number}`
      : `${prefix}DRAFT`;

  const hasGst = Boolean(invoice.apply_gst) && Number(invoice.gst_percent || 0) > 0;
  const remainingPaise = Math.max(0, Number(invoice.total_amount_paise) - Number(invoice.amount_paid_paise || 0));

  const hasBank =
    settings.bank_account_name ||
    settings.bank_account_number ||
    settings.bank_ifsc ||
    settings.bank_name ||
    settings.bank_branch;
  const hasUpi = Boolean(settings.upi_id);

  const clientPrimary = invoice.company_name || invoice.client_name;
  const clientSecondary = '';

  const monthShort = getShortMonth(invoice);
  const qtyDisplay = Number(invoice.quantity ?? 1);

  let renderedItems = null;
  if (Array.isArray(invoice.line_items) && invoice.line_items.length > 0) {
    renderedItems = invoice.line_items;
  } else if (invoice.line_items_json) {
    try {
      const parsed = JSON.parse(invoice.line_items_json);
      if (Array.isArray(parsed) && parsed.length > 0) {
        renderedItems = parsed;
      }
    } catch {
      // ignore invalid JSON
    }
  }
  if (!renderedItems) {
    renderedItems = [
      {
        description: invoice.service_description || 'Social media marketing',
        quantity: qtyDisplay,
        amount_paise: invoice.subtotal_paise,
      },
    ];
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Invoice ${escapeHtml(invNumberLabel)} - ${escapeHtml(clientPrimary)}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Poppins', 'Inter', 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
    color: #2f2924;
    background: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .page {
    width: 794px;
    min-height: 1122px;
    margin: 0 auto;
    background: #ffffff;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    position: relative;
    overflow: hidden;
  }

  /* Top Geometric Banner */
  .top-banner {
    position: relative;
    width: 100%;
    height: 186px;
  }
  .tan-strip {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 114px;
    background: ${tanAccent};
  }
  .brown-top-cap {
    position: absolute;
    top: 0;
    right: 0;
    width: 68%;
    height: 40px;
    background: ${theme};
    clip-path: polygon(0 0, 100% 0, 100% 100%, 42px 100%);
  }
  .brown-header-right {
    position: absolute;
    top: 39px;
    right: 0;
    width: 48%;
    height: 147px;
    background: ${theme};
    clip-path: polygon(68px 0, 100% 0, 100% 100%, 0 100%);
    padding: 18px 46px 18px 82px;
    color: #ffffff;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .header-meta {
    font-size: 14px;
    font-weight: 600;
    line-height: 1.55;
    letter-spacing: 0.01em;
  }
  .invoice-to-heading {
    font-size: 27px;
    font-weight: 800;
    letter-spacing: 0.04em;
    line-height: 1;
    margin-bottom: 4px;
  }
  .logo-wrap {
    position: absolute;
    top: 28px;
    left: 44px;
    z-index: 3;
  }
  .logo-img {
    height: 58px;
    max-width: 240px;
    object-fit: contain;
    display: block;
  }
  .logo-fallback {
    background: #3d1d72;
    color: #ffffff;
    padding: 10px 18px;
    border-radius: 4px;
    font-weight: 800;
    font-size: 18px;
    letter-spacing: 0.02em;
  }
  .from-label-top {
    position: absolute;
    top: 142px;
    left: 52px;
    font-size: 15px;
    font-weight: 500;
    letter-spacing: 0.04em;
    color: ${theme};
  }

  /* Parties Block */
  .main-body {
    padding: 18px 52px 24px;
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .parties-grid {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 36px;
    margin-bottom: 36px;
  }
  .from-col {
    width: 50%;
  }
  .to-col {
    width: 44%;
    padding-left: 16px;
  }
  .party-title {
    font-size: 20px;
    font-weight: 800;
    color: ${theme};
    margin-bottom: 6px;
    letter-spacing: 0.01em;
  }
  .party-address {
    font-size: 13px;
    color: #3f3832;
    line-height: 1.5;
    white-space: pre-line;
  }
  .party-contact {
    margin-top: 12px;
    font-size: 15px;
    color: #2f2924;
    line-height: 1.55;
    font-weight: 500;
  }
  .party-extra {
    margin-top: 6px;
    font-size: 12.5px;
    color: #57534e;
    line-height: 1.45;
  }

  /* Items Table */
  table {
    width: 100%;
    border-collapse: collapse;
    margin-top: 4px;
  }
  thead th {
    background: ${theme};
    color: #ffffff;
    font-size: 13.5px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    padding: 13px 16px;
    text-align: left;
  }
  thead th.center { text-align: center; }
  thead th.right { text-align: right; padding-right: 24px; }
  tbody td {
    padding: 26px 16px 20px;
    font-size: 14px;
    color: #3f3832;
    vertical-align: top;
  }
  tbody td.center { text-align: center; }
  tbody td.right {
    text-align: right;
    padding-right: 24px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .table-spacer {
    min-height: 95px;
    border-bottom: 1.5px solid #d6d0c8;
  }

  /* Totals */
  .totals-wrap {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    margin-top: 24px;
    gap: 6px;
  }
  .sub-line {
    width: 310px;
    display: flex;
    justify-content: space-between;
    padding: 4px 22px;
    font-size: 13.5px;
    color: #44403c;
  }
  .total-bar {
    width: 310px;
    background: ${theme};
    color: #ffffff;
    padding: 11px 22px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 18px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .balance-line {
    width: 310px;
    display: flex;
    justify-content: space-between;
    padding: 2px 22px;
    font-size: 12.5px;
    font-weight: 600;
    color: #57534e;
  }

  /* Bottom Info */
  .bottom-section {
    margin-top: auto;
    padding-top: 32px;
    display: flex;
    justify-content: space-between;
    align-items: flex-end;
    gap: 24px;
  }
  .payment-info {
    max-width: 58%;
    font-size: 13.5px;
    color: #2f2924;
    line-height: 1.55;
  }
  .payment-info-heading {
    font-size: 14px;
    font-weight: 700;
    color: ${theme};
    letter-spacing: 0.04em;
    text-transform: uppercase;
    margin-bottom: 10px;
  }
  .bank-label {
    font-weight: 700;
    margin-bottom: 2px;
  }
  .notes-block {
    margin-top: 10px;
    font-size: 12px;
    color: #57534e;
  }
  .right-brand-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 8px;
  }
  .sig-wrap {
    margin-bottom: 6px;
    text-align: center;
  }
  .sig-img {
    max-height: 48px;
    max-width: 160px;
    object-fit: contain;
  }
  .sig-caption {
    font-size: 11px;
    color: #57534e;
    border-top: 1px solid #a8a29e;
    padding-top: 3px;
    margin-top: 2px;
  }
  .bni-img {
    width: 72px;
    height: 72px;
    object-fit: contain;
  }
  .website-text {
    font-size: 15.5px;
    font-weight: 600;
    color: #2f2924;
    letter-spacing: 0.01em;
  }

  /* Footer */
  .footer-wrap {
    margin-top: 22px;
    width: 100%;
  }
  .footer-ribbon {
    width: 63%;
    background: ${theme};
    color: #ffffff;
    padding: 16px 48px;
    font-size: 13.5px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    clip-path: polygon(0 0, calc(100% - 36px) 0, 100% 100%, 0 100%);
  }
  .footer-tan {
    width: 100%;
    height: 24px;
    background: ${tanAccent};
  }

  @page {
    size: A4;
    margin: 0;
  }
</style>
</head>
<body>
  <div class="page">
    <div>
      <div class="top-banner">
        <div class="tan-strip"></div>
        <div class="brown-top-cap"></div>
        <div class="brown-header-right">
          <div class="header-meta">
            <div>Invoice Date : ${escapeHtml(formatDDMMYYYY(invoice.invoice_date))}</div>
            <div>Invoice No: ${escapeHtml(invNumberLabel)}</div>
          </div>
          <div class="invoice-to-heading">INVOICE TO:</div>
        </div>

        <div class="logo-wrap">
          ${
            logoUri
              ? `<img src="${logoUri}" alt="${escapeHtml(settings.business_name || 'Digital Amnik')}" class="logo-img" />`
              : `<div class="logo-fallback">${escapeHtml(settings.business_name || 'Digital Amnik')}</div>`
          }
        </div>
        <div class="from-label-top">FROM :</div>
      </div>

      <div class="main-body">
        <div class="parties-grid">
          <div class="from-col">
            <div class="party-title">${escapeHtml(settings.business_name || 'Digital Amnik')}</div>
            ${
              settings.business_address
                ? `<div class="party-address">${escapeHtml(settings.business_address)}</div>`
                : ''
            }
            <div class="party-contact">
              ${settings.business_email ? `<div>${escapeHtml(settings.business_email)}</div>` : ''}
              ${settings.business_phone ? `<div>${escapeHtml(settings.business_phone)}</div>` : ''}
            </div>
            ${
              settings.business_gstin
                ? `<div class="party-extra">GSTIN: ${escapeHtml(settings.business_gstin)}</div>`
                : ''
            }
          </div>

          <div class="to-col">
            <div class="party-title" style="text-transform: uppercase;">${escapeHtml(clientPrimary)}</div>
            ${
              clientSecondary
                ? `<div class="party-extra" style="margin-top:0; margin-bottom:4px; font-weight:600;">${escapeHtml(clientSecondary)}</div>`
                : ''
            }
            ${
              invoice.billing_address
                ? `<div class="party-address" style="text-transform: uppercase;">${escapeHtml(invoice.billing_address)}</div>`
                : ''
            }
            <div class="party-contact">
              ${invoice.client_phone ? `<div>${escapeHtml(invoice.client_phone)}</div>` : ''}
            </div>
            <div class="party-extra">
              ${invoice.client_email ? `<div>${escapeHtml(invoice.client_email)}</div>` : ''}
              ${invoice.client_gstin ? `<div>GSTIN: ${escapeHtml(invoice.client_gstin)}</div>` : ''}
            </div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width: 10%;">NO.</th>
              <th style="width: 44%;">SERVICE</th>
              <th class="center" style="width: 16%;">MONTH</th>
              <th class="center" style="width: 12%;">NOS</th>
              <th class="right" style="width: 18%;">AMOUNT</th>
            </tr>
          </thead>
          <tbody>
            ${renderedItems
              .map(
                (item, idx) => `<tr>
              <td>${String(idx + 1).padStart(2, '0')}</td>
              <td>${escapeHtml(item.description || 'Social media marketing')}</td>
              <td class="center">${escapeHtml(item.month ? String(item.month).trim().toUpperCase() : monthShort)}</td>
              <td class="center">${escapeHtml(String(Number(item.quantity ?? 1)))}</td>
              <td class="right">${escapeHtml(
                formatSlashAmountSpaced(
                  item.amount_paise ?? Math.round(Number(item.quantity ?? 1) * Number(item.rate_paise || 0))
                )
              )}</td>
            </tr>`
              )
              .join('\n            ')}
          </tbody>
        </table>
        <div class="table-spacer"></div>

        <div class="totals-wrap">
          ${
            hasGst
              ? `<div class="sub-line">
                  <span>Subtotal</span>
                  <span>${escapeHtml(formatSlashAmount(invoice.subtotal_paise))}</span>
                </div>
                <div class="sub-line">
                  <span>GST (${escapeHtml(String(invoice.gst_percent))}%)</span>
                  <span>${escapeHtml(formatSlashAmount(invoice.gst_amount_paise))}</span>
                </div>`
              : ''
          }
          <div class="total-bar">
            <span>Total:</span>
            <span>${escapeHtml(formatSlashAmount(invoice.total_amount_paise))}</span>
          </div>
          ${
            Number(invoice.amount_paid_paise || 0) > 0 && remainingPaise > 0
              ? `<div class="balance-line" style="color:#15803d;">
                  <span>Amount Paid</span>
                  <span>-${escapeHtml(formatSlashAmount(invoice.amount_paid_paise))}</span>
                </div>
                <div class="balance-line" style="color:#b91c1c;">
                  <span>Balance Due</span>
                  <span>${escapeHtml(formatSlashAmount(remainingPaise))}</span>
                </div>`
              : ''
          }
        </div>

        <div class="bottom-section">
          <div class="payment-info">
            ${
              hasBank || hasUpi
                ? `<div class="payment-info-heading">PAYMENT INFO :</div>
                   ${
                     hasBank
                       ? `<div class="bank-label">Bank Details:</div>
                          ${settings.bank_account_name ? `<div>Name: ${escapeHtml(settings.bank_account_name)}</div>` : ''}
                          ${settings.bank_account_number ? `<div>Account Number: ${escapeHtml(settings.bank_account_number)}</div>` : ''}
                          ${settings.bank_ifsc ? `<div>IFSC Code - ${escapeHtml(settings.bank_ifsc)}</div>` : ''}
                          ${settings.bank_name ? `<div>Bank: ${escapeHtml(settings.bank_name)}${settings.bank_branch ? ` (${escapeHtml(settings.bank_branch)})` : ''}</div>` : ''}`
                       : ''
                   }
                   ${hasUpi ? `<div style="margin-top:6px;"><strong>UPI ID:</strong> ${escapeHtml(settings.upi_id)}</div>` : ''}`
                : ''
            }
            ${
              settings.payment_terms || invoice.notes
                ? `<div class="notes-block">
                    ${settings.payment_terms ? `<div>${escapeHtml(settings.payment_terms)}</div>` : ''}
                    ${invoice.notes ? `<div style="margin-top:4px;">Note: ${escapeHtml(invoice.notes)}</div>` : ''}
                  </div>`
                : ''
            }
          </div>

          <div class="right-brand-col">
            ${
              sigUri || settings.authorized_signatory
                ? `<div class="sig-wrap">
                    ${sigUri ? `<img src="${sigUri}" alt="Signature" class="sig-img" />` : ''}
                    <div class="sig-caption">${escapeHtml(settings.authorized_signatory || 'Authorized Signatory')}</div>
                  </div>`
                : ''
            }
            ${bniUri ? `<img src="${bniUri}" alt="Proud BNI Member" class="bni-img" />` : ''}
            ${
              settings.business_website
                ? `<div class="website-text">${escapeHtml(settings.business_website)}</div>`
                : ''
            }
          </div>
        </div>
      </div>
    </div>

    <div class="footer-wrap">
      <div class="footer-ribbon">
        ${escapeHtml(settings.invoice_footer || 'THANK YOU FOR BUSINESS WITH US.')}
      </div>
      <div class="footer-tan"></div>
    </div>
  </div>
</body>
</html>`;
}

module.exports = {
  renderInvoiceHtml,
  escapeHtml,
  fileToDataUri,
};
