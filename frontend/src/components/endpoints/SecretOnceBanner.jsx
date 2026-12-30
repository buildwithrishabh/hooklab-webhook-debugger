import { AlertTriangle, X } from 'lucide-react';
import { CopyButton } from '../ui/CopyButton.jsx';

export function SecretOnceBanner({ secret, endpointName, onDismiss }) {
  if (!secret) return null;

  return (
    <div
      role="alert"
      className="rounded-xl border border-amber-500/40 bg-[#1a150a] p-4 shadow-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-amber-200">
              Signing secret for {endpointName || 'endpoint'} — copy it now
            </h3>
            <p className="mt-0.5 text-[11px] text-amber-200/75 leading-relaxed">
              This secret is stored encrypted and will never be shown again. Store it in your environment variables before dismissing.
            </p>
          </div>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss signing secret banner"
            className="rounded p-1 text-amber-300/70 hover:bg-amber-500/15 hover:text-amber-100 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-[#0d0a05] px-3 py-2">
        <code className="flex-1 min-w-0 truncate font-mono text-xs text-amber-100 select-all">
          {secret}
        </code>
        <CopyButton value={secret} label="Copy secret" successMessage="Signing secret copied" size="xs" />
      </div>
    </div>
  );
}
