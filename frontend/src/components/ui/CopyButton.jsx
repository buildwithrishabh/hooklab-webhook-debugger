import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useToast } from '../../context/ToastContext.jsx';

export function CopyButton({ value, label, successMessage = 'Copied to clipboard', className = '', size = 'sm' }) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();

  async function handleCopy(e) {
    e.stopPropagation();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(true);
      toast.success(successMessage, { duration: 1800 });
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error('Clipboard permission denied');
    }
  }

  const iconSize = size === 'xs' ? 'w-3 h-3' : 'w-3.5 h-3.5';

  return (
    <button
      type="button"
      onClick={handleCopy}
      title={label || 'Copy'}
      aria-label={label || 'Copy to clipboard'}
      className={`inline-flex items-center gap-1 rounded border border-[#2b374d] bg-[#111722] hover:bg-[#1a2436] text-[#93a1b5] hover:text-white transition-colors ${
        size === 'xs' ? 'px-1.5 py-0.5 text-[11px]' : 'px-2 py-1 text-xs'
      } ${className}`}
    >
      {copied ? (
        <Check className={`${iconSize} text-emerald-400 shrink-0`} />
      ) : (
        <Copy className={`${iconSize} shrink-0`} />
      )}
      {label && <span>{copied ? 'Copied' : label}</span>}
    </button>
  );
}
