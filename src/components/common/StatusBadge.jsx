import React from 'react';
import { getStatusBadgeStyle, getPriorityBadgeStyle } from '../../utilities/formatters';

export function StatusBadge({ status, size = 'sm' }) {
  const sizeClass = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-full border whitespace-nowrap ${sizeClass} ${getStatusBadgeStyle(status)}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          status === 'Completed' || status === 'Approved'
            ? 'bg-[#22966B]'
            : status === 'In Progress' || status === 'Under Review'
            ? 'bg-[#174D3B]'
            : status === 'Rejected'
            ? 'bg-[#B94A48]'
            : status === 'Delayed' || status === 'Escalated'
            ? 'bg-[#D96B43]'
            : 'bg-[#C7852B]'
        }`}
      />
      {status}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md border whitespace-nowrap ${getPriorityBadgeStyle(priority)}`}
    >
      {priority}
    </span>
  );
}
