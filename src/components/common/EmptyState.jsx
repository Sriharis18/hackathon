import React from 'react';
import { Inbox } from 'lucide-react';

export default function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 bg-white/70 border border-dashed border-[#A8C8B5] rounded-2xl">
      <div className="w-12 h-12 rounded-2xl bg-[#E9F4ED] text-[#174D3B] flex items-center justify-center mb-3">
        <Icon className="w-6 h-6" />
      </div>
      <h4 className="text-sm font-semibold text-[#252B27]">{title}</h4>
      {description && <p className="text-xs text-[#777E78] mt-1 max-w-md">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
