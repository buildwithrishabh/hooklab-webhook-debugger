import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-[#EAB308] hover:bg-[#FACC15] text-[#0B0C0E] font-semibold border border-[#EAB308] disabled:opacity-50',
  secondary:
    'bg-[#16181D] hover:bg-[#1E2128] text-[#F2F4F8] border border-[#2C3038] hover:border-[#3A404B] disabled:opacity-50',
  ghost:
    'bg-transparent hover:bg-[#16181D] text-[#A1A8B3] hover:text-[#F2F4F8] border border-transparent disabled:opacity-50',
  danger:
    'bg-[#EF4444]/10 hover:bg-[#EF4444]/18 text-[#FCA5A5] border border-[#EF4444]/30 disabled:opacity-50',
  dangerSolid:
    'bg-[#DC2626] hover:bg-[#EF4444] text-white font-semibold border border-[#DC2626] disabled:opacity-50',
};

const SIZES = {
  xs: 'text-[11px] px-2 py-1 rounded gap-1',
  sm: 'text-xs px-2.5 py-1.5 rounded gap-1.5',
  md: 'text-[13px] px-3.5 py-2 rounded gap-2',
};

export function Button({
  children,
  variant = 'secondary',
  size = 'sm',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-medium transition-colors duration-150 whitespace-nowrap select-none ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
}
