import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { History, Lock, Search, ArrowUpRight } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { formatDateTime } from '../utilities/formatters';
import EmptyState from '../components/common/EmptyState';

export default function AuditLogsPage() {
  const { auditLogs } = useApp();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [eventFilter, setEventFilter] = useState('All');

  const eventTypes = useMemo(() => {
    const set = new Set(auditLogs.map((l) => l.event));
    return ['All', ...Array.from(set)];
  }, [auditLogs]);

  const filteredLogs = useMemo(() => {
    return auditLogs.filter((l) => {
      if (eventFilter !== 'All' && l.event !== eventFilter) return false;
      const q = search.trim().toLowerCase();
      if (q) {
        return (
          l.requestId.toLowerCase().includes(q) ||
          l.userName.toLowerCase().includes(q) ||
          l.description.toLowerCase().includes(q) ||
          l.department.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [auditLogs, search, eventFilter]);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E9E5D9] rounded-2xl p-5 shadow-card flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#22966B] inline-flex items-center gap-1">
            <Lock className="w-3 h-3" />
            Immutable Compliance Ledger
          </span>
          <h2 className="text-xl font-bold text-[#252B27] font-display mt-0.5 flex items-center gap-2">
            <History className="w-5 h-5 text-[#174D3B]" />
            Execution History & Audit Logs ({filteredLogs.length})
          </h2>
          <p className="text-xs text-[#777E78] mt-0.5">
            Chronological, append-only audit trail. Events cannot be edited or deleted from the interface.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#777E78] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Request ID, actor, event..."
              className="pl-8 pr-3 py-2 text-xs rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] focus:outline-none focus:border-[#22966B]"
            />
          </div>
          <select
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl bg-[#F7F6F0] border border-[#E9E5D9]"
          >
            {eventTypes.map((ev) => (
              <option key={ev} value={ev}>{ev}</option>
            ))}
          </select>
        </div>
      </div>

      {filteredLogs.length === 0 ? (
        <EmptyState
          icon={History}
          title="No audit events match your search"
          description="Try clearing your search or event filter."
        />
      ) : (
        <div className="bg-white border border-[#E9E5D9] rounded-2xl p-6 shadow-card">
          <div className="relative pl-6 space-y-5 before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-[#A8C8B5]/60">
            {filteredLogs.map((log) => (
              <div key={log.id} className="relative">
                <span className="absolute -left-[21px] top-1.5 w-3 h-3 rounded-full bg-[#174D3B] ring-4 ring-[#E9F4ED]" />
                <div className="p-4 rounded-xl bg-[#F7F6F0] border border-[#E9E5D9] flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-md bg-[#E9F4ED] text-[#174D3B] text-[11px] font-bold">
                        {log.event}
                      </span>
                      {log.requestId && log.requestId.startsWith('FLW-') ? (
                        <button
                          onClick={() => navigate(`/requests/${log.requestId}`)}
                          className="font-mono text-xs font-bold text-[#22966B] hover:underline inline-flex items-center gap-0.5"
                        >
                          {log.requestId}
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      ) : (
                        <span className="font-mono text-[11px] text-[#777E78]">{log.requestId}</span>
                      )}
                      <span className="text-[11px] text-[#777E78]">• {log.department}</span>
                    </div>
                    <p className="text-xs text-[#252B27]">{log.description}</p>
                  </div>

                  <div className="text-left md:text-right shrink-0 text-[11px] text-[#777E78]">
                    <p className="font-semibold text-[#252B27]">{log.userName}</p>
                    <p>{formatDateTime(log.timestamp)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
