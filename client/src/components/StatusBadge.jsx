import React from 'react';

const COLOR_STYLES = {
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  orange: 'bg-orange-50 text-orange-700 border-orange-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
};

const DOT_STYLES = {
  green: 'bg-emerald-500',
  orange: 'bg-orange-500',
  red: 'bg-red-500',
  blue: 'bg-blue-500',
};

export default function StatusBadge({ invoice }) {
  const color = invoice.status_color || 'blue';
  const style = COLOR_STYLES[color] || COLOR_STYLES.blue;
  const dot = DOT_STYLES[color] || DOT_STYLES.blue;

  return (
    <div className="inline-flex flex-col items-start gap-0.5">
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border whitespace-nowrap ${style}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
        {invoice.badge_label}
      </span>
      {invoice.status_detail && (
        <span className="text-[11px] text-slate-500 leading-tight">{invoice.status_detail}</span>
      )}
    </div>
  );
}
