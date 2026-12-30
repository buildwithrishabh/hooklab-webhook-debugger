import { useMemo, useState } from 'react';
import { CopyButton } from './CopyButton.jsx';

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function highlightJson(jsonText) {
  const escaped = escapeHtml(jsonText);
  return escaped.replace(
    /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g,
    (match) => {
      if (/^"/.test(match)) {
        if (/:$/.test(match)) {
          return `<span class="json-key">${match}</span>`;
        }
        return `<span class="json-string">${match}</span>`;
      }
      if (/true|false/.test(match)) return `<span class="json-boolean">${match}</span>`;
      if (/null/.test(match)) return `<span class="json-null">${match}</span>`;
      return `<span class="json-number">${match}</span>`;
    }
  );
}

export function JsonViewer({ data, rawText, title, maxHeight = '28rem' }) {
  const [mode, setMode] = useState('pretty');

  const { isJson, pretty, raw } = useMemo(() => {
    if (data !== null && data !== undefined && typeof data === 'object') {
      const p = JSON.stringify(data, null, 2);
      return { isJson: true, pretty: p, raw: rawText ?? JSON.stringify(data) };
    }
    const text = rawText ?? (data !== null && data !== undefined ? String(data) : '');
    if (!text) return { isJson: false, pretty: '', raw: '' };
    try {
      const parsed = JSON.parse(text);
      return { isJson: true, pretty: JSON.stringify(parsed, null, 2), raw: text };
    } catch {
      return { isJson: false, pretty: text, raw: text };
    }
  }, [data, rawText]);

  const displayed = mode === 'pretty' ? pretty : raw;
  const highlighted = useMemo(
    () => (isJson && mode === 'pretty' ? highlightJson(pretty) : null),
    [isJson, mode, pretty]
  );

  if (!raw) {
    return (
      <div className="rounded-lg border border-[#1e2736] bg-[#0a0d14] px-4 py-8 text-center text-xs text-slate-500 font-mono">
        Empty body
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[#1e2736] bg-[#0a0d14] overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-[#1e2736] bg-[#0f141e] px-3 py-1.5">
        <span className="font-mono text-[11px] text-slate-400">
          {title || (isJson ? 'application/json' : 'text/plain')}
        </span>
        <div className="flex items-center gap-1.5">
          {isJson && (
            <div className="inline-flex rounded border border-[#2b374d] bg-[#090c12] p-0.5 text-[10px] font-mono">
              <button
                type="button"
                onClick={() => setMode('pretty')}
                className={`px-2 py-0.5 rounded transition-colors ${
                  mode === 'pretty'
                    ? 'bg-[#1e293b] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Pretty
              </button>
              <button
                type="button"
                onClick={() => setMode('raw')}
                className={`px-2 py-0.5 rounded transition-colors ${
                  mode === 'raw'
                    ? 'bg-[#1e293b] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Raw
              </button>
            </div>
          )}
          <CopyButton value={displayed} size="xs" label="Copy" />
        </div>
      </div>
      <div className="overflow-auto p-3.5" style={{ maxHeight }}>
        {highlighted ? (
          <pre
            className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-words"
            dangerouslySetInnerHTML={{ __html: highlighted }}
          />
        ) : (
          <pre className="font-mono text-xs leading-relaxed text-slate-300 whitespace-pre-wrap break-all">
            {displayed}
          </pre>
        )}
      </div>
    </div>
  );
}
