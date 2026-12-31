import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-[#eab308] hover:bg-[#facc15] active:translate-y-px text-[#09090b] font-semibold border border-[#eab308] hover:border-[#fde047] shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] disabled:opacity-50',
  secondary:
    'bg-[#141417] hover:bg-[#1c1c20] text-[#f4f4f5] border border-white/10 hover:border-white/20 disabled:opacity-50',
  ghost:
    'bg-transparent hover:bg-[#1c1c20] text-[#a1a1aa] hover:text-[#f4f4f5] border border-transparent disabled:opacity-50',
  danger:
    'bg-rose-500/10 hover:bg-rose-500/18 text-rose-300 border border-rose-500/30 disabled:opacity-50',
  dangerSolid:
    'bg-rose-600 hover:bg-rose-500 text-white font-semibold border border-rose-600 disabled:opacity-50',
};

const SIZES = {
  xs: 'text-[11px] px-2 py-1 rounded-md gap-1 h-7',
  sm: 'text-xs px-3 py-1.5 rounded-md gap-1.5 h-8',
  md: 'text-[13px] px-4 py-2 rounded-md gap-2 h-9',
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
      className={`inline-flex items-center justify-center font-medium transition-all duration-150 ease-out whitespace-nowrap select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#eab308] ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
}
