import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-emerald-500 hover:bg-emerald-400 text-[#07110b] font-semibold border border-emerald-400/50 shadow-sm disabled:opacity-50',
  secondary:
    'bg-[#111722] hover:bg-[#182030] text-[#e6ecf5] border border-[#2b374d] disabled:opacity-50',
  ghost:
    'bg-transparent hover:bg-[#161e2c] text-[#93a1b5] hover:text-[#e6ecf5] border border-transparent disabled:opacity-50',
  danger:
    'bg-rose-500/12 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 disabled:opacity-50',
  dangerSolid:
    'bg-rose-500 hover:bg-rose-400 text-white font-semibold border border-rose-400/50 disabled:opacity-50',
};

const SIZES = {
  xs: 'text-[11px] px-2 py-1 rounded-md gap-1',
  sm: 'text-xs px-2.5 py-1.5 rounded-md gap-1.5',
  md: 'text-sm px-3.5 py-2 rounded-lg gap-2',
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
