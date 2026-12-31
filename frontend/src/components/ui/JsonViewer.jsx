import { useMemo, useState } from 'react';
import { CopyButton } from './CopyButton.jsx';

const HIGHLIGHT_LIMIT_BYTES = 100 * 1024; // 100 KB
const JSON_TOKEN_REGEX =
  /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;

function renderHighlightedJson(jsonText) {
  const nodes = [];
  let lastIndex = 0;
  let key = 0;
  JSON_TOKEN_REGEX.lastIndex = 0;

  let match;
  while ((match = JSON_TOKEN_REGEX.exec(jsonText)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(jsonText.slice(lastIndex, match.index));
    }

    const token = match[0];
    let cls = 'json-number';
    if (token.startsWith('"')) {
      cls = match[2] ? 'json-key' : 'json-string';
    } else if (token === 'true' || token === 'false') {
      cls = 'json-boolean';
    } else if (token === 'null') {
      cls = 'json-null';
    }

    nodes.push(
      <span key={key++} className={cls}>
        {token}
      </span>
    );

    lastIndex = JSON_TOKEN_REGEX.lastIndex;
  }

  if (lastIndex < jsonText.length) {
    nodes.push(jsonText.slice(lastIndex));
  }

  return nodes;
}

export function JsonViewer({ data, rawText, title, maxHeight = '28rem' }) {
  const [mode, setMode] = useState('pretty');

  const { isJson, pretty, raw, highlightSkipped } = useMemo(() => {
    if (data !== null && data !== undefined && typeof data === 'object') {
      const p = JSON.stringify(data, null, 2);
      return {
        isJson: true,
        pretty: p,
        raw: rawText ?? JSON.stringify(data),
        highlightSkipped: p.length > HIGHLIGHT_LIMIT_BYTES,
      };
    }
    const text = rawText ?? (data !== null && data !== undefined ? String(data) : '');
    if (!text) return { isJson: false, pretty: '', raw: '', highlightSkipped: false };
    try {
      const parsed = JSON.parse(text);
      const p = JSON.stringify(parsed, null, 2);
      return {
        isJson: true,
        pretty: p,
        raw: text,
        highlightSkipped: p.length > HIGHLIGHT_LIMIT_BYTES,
      };
    } catch {
      return { isJson: false, pretty: text, raw: text, highlightSkipped: false };
    }
  }, [data, rawText]);

  const displayed = mode === 'pretty' ? pretty : raw;
  const shouldHighlight = isJson && mode === 'pretty' && !highlightSkipped;
  const highlightedNodes = useMemo(
    () => (shouldHighlight ? renderHighlightedJson(pretty) : null),
    [shouldHighlight, pretty]
  );

  if (!raw) {
    return (
      <div className="rounded-lg border border-[#22252B] bg-[#0D0F12] px-4 py-8 text-center text-xs text-slate-500 font-mono">
        Empty body
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[#22252B] bg-[#0D0F12] overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-[#22252B] bg-[#14161B] px-3 py-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[11px] text-slate-400 truncate">
            {title || (isJson ? 'application/json' : 'text/plain')}
          </span>
          {isJson && mode === 'pretty' && highlightSkipped && (
            <span className="font-mono text-[10px] text-amber-300/90 whitespace-nowrap">
              Highlighting skipped for large payload
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {isJson && (
            <div className="inline-flex rounded border border-[#32363F] bg-[#0B0C0E] p-0.5 text-[10px] font-mono">
              <button
                type="button"
                onClick={() => setMode('pretty')}
                className={`px-2 py-0.5 rounded transition-colors ${
                  mode === 'pretty'
                    ? 'bg-[#262A33] text-white'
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
                    ? 'bg-[#262A33] text-white'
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
        {highlightedNodes ? (
          <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-slate-300">
            {highlightedNodes}
          </pre>
        ) : (
          <pre className="font-mono text-xs leading-relaxed text-slate-300 whitespace-pre-wrap break-all">
            {displayed}
          </pre>
        )}
      </div>
    </div>
  );
}
