import React from 'react';

export default function BrandLogo({ collapsed = false, dark = false }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="w-9 h-9 rounded-xl bg-[#174D3B] flex items-center justify-center shadow-sm shrink-0 border border-[#22966B]/40">
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M4 7H14M14 7L11 4M14 7L11 10"
            stroke="#A8C8B5"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M20 12H10M10 12L13 9M10 12L13 15"
            stroke="#F7F6F0"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M4 17H16M16 17L13 14M16 17L13 20"
            stroke="#22966B"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {!collapsed && (
        <div className="leading-tight">
          <span className={`font-display font-extrabold text-base tracking-tight ${dark ? 'text-[#F7F6F0]' : 'text-[#174D3B]'}`}>
            FlowPilot <span className={dark ? 'text-[#6EE7B7]' : 'text-[#197553]'}>AI</span>
          </span>
          <p className={`text-[10px] font-medium tracking-wide uppercase ${dark ? 'text-[#D8EDE1]' : 'text-[#525953]'}`}>
            Autonomous Workflows
          </p>
        </div>
      )}
    </div>
  );
}
