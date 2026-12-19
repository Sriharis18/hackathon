import React from 'react';

export default function StatCard({ title, value, subtitle, icon: Icon, trend, accent = 'emerald', onClick }) {
  const accentStyles = {
    emerald: 'bg-[#E9F4ED] text-[#174D3B]',
    forest: 'bg-[#174D3B] text-[#F7F6F0]',
    orange: 'bg-[#E89A55]/20 text-[#9A4815]',
    red: 'bg-[#E58B83]/25 text-[#8E2A23]',
    yellow: 'bg-[#F5D98B]/45 text-[#7A5413]',
    sage: 'bg-[#F0EFE7] text-[#174D3B]',
  };

  return (
    <div
      onClick={onClick}
      className={`bg-white/95 border border-[#E9E5D9] rounded-2xl p-5 shadow-card transition-all duration-200 ${
        onClick ? 'cursor-pointer hover:border-[#A8C8B5] hover:shadow-elevated' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-[#777E78]">{title}</p>
          <p className="mt-2 text-2xl font-bold text-[#252B27] font-display tracking-tight">{value}</p>
        </div>
        {Icon && (
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${accentStyles[accent] || accentStyles.emerald}`}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
      {(subtitle || trend) && (
        <div className="mt-3 flex items-center justify-between text-xs text-[#777E78]">
          <span>{subtitle}</span>
          {trend && <span className="font-medium text-[#22966B]">{trend}</span>}
        </div>
      )}
    </div>
  );
}
