import { Loader2 } from 'lucide-react';

export function Spinner({ label = 'Loading…', fullScreen = false }) {
  const inner = (
    <div className="flex items-center gap-2.5 text-xs font-mono text-slate-400">
      <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
      <span>{label}</span>
    </div>
  );

  if (fullScreen) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#090c12]">
        {inner}
      </div>
    );
  }
  return <div className="flex items-center justify-center py-12">{inner}</div>;
}
