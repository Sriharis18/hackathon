export function formatCurrency(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return '₹0';
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(amount));
}

export function formatDate(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDurationBetween(startIso, endIso = new Date().toISOString()) {
  if (!startIso) return '—';
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return '—';
  const diffMs = Math.max(0, end - start);
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const remHours = hours % 24;
    return `${days}d ${remHours}h`;
  }
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function getHoursOverdue(dueIso, referenceIso = new Date().toISOString()) {
  if (!dueIso) return 0;
  const due = new Date(dueIso).getTime();
  const ref = new Date(referenceIso).getTime();
  if (Number.isNaN(due) || Number.isNaN(ref) || ref <= due) return 0;
  return Math.round((ref - due) / (1000 * 60 * 60));
}

export function getInitials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function getStatusBadgeStyle(status) {
  switch (status) {
    case 'Completed':
    case 'Approved':
      return 'bg-[#E9F4ED] text-[#174D3B] border-[#A8C8B5]';
    case 'In Progress':
    case 'Under Review':
      return 'bg-[#22966B]/15 text-[#174D3B] border-[#22966B]/40';
    case 'Pending Approval':
    case 'Submitted':
    case 'Waiting for Department':
    case 'Waiting':
      return 'bg-[#F5D98B]/45 text-[#7A5413] border-[#E89A55]/40';
    case 'Delayed':
    case 'Escalated':
    case 'Clarification Requested':
      return 'bg-[#E89A55]/20 text-[#9A4815] border-[#E89A55]/60';
    case 'Rejected':
      return 'bg-[#E58B83]/25 text-[#8E2A23] border-[#E58B83]/60';
    default:
      return 'bg-[#F0EFE7] text-[#252B27] border-[#E9E5D9]';
  }
}

export function getPriorityBadgeStyle(priority) {
  switch (priority) {
    case 'Critical':
      return 'bg-[#E58B83]/25 text-[#8E2A23] border-[#E58B83]/60';
    case 'High':
      return 'bg-[#E89A55]/20 text-[#9A4815] border-[#E89A55]/50';
    case 'Medium':
      return 'bg-[#F5D98B]/40 text-[#7A5413] border-[#E89A55]/30';
    default:
      return 'bg-[#E9F4ED] text-[#174D3B] border-[#A8C8B5]/60';
  }
}
