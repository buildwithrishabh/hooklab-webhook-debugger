import { useState } from 'react';
import { GitCompare, X } from 'lucide-react';
import { Modal } from '../ui/Modal.jsx';
import { Button } from '../ui/Button.jsx';
import { shortId } from '../../lib/format.js';

function DiffSection({ title, diff }) {
  const addedEntries = Object.entries(diff?.added || {});
  const removedEntries = Object.entries(diff?.removed || {});
  const modifiedEntries = Object.entries(diff?.modified || {});
  const total = addedEntries.length + removedEntries.length + modifiedEntries.length;

  return (
    <div className="rounded-lg border border-[#1e2736] bg-[#0a0d14] overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#1e2736] bg-[#0f141e] px-3.5 py-2">
        <span className="font-mono text-xs font-semibold text-slate-200">{title}</span>
        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
          {total === 0 ? 'identical' : `${total} change${total === 1 ? '' : 's'}`}
        </span>
      </div>

      {total === 0 ? (
        <p className="px-4 py-6 text-center font-mono text-xs text-slate-500">
          No differences found.
        </p>
      ) : (
        <div className="divide-y divide-[#1e2736] font-mono text-xs">
          {addedEntries.map(([key, value]) => (
            <div key={`add-${key}`} className="flex items-start gap-3 px-3.5 py-2 bg-emerald-500/[0.06]">
              <span className="text-emerald-400 font-bold shrink-0 select-none">+</span>
              <span className="text-emerald-200 break-all shrink-0 min-w-[8rem] max-w-[40%]">{key}</span>
              <span className="text-emerald-300/90 break-all flex-1">
                {typeof value === 'string' ? value : JSON.stringify(value)}
              </span>
            </div>
          ))}
          {removedEntries.map(([key, value]) => (
            <div key={`rem-${key}`} className="flex items-start gap-3 px-3.5 py-2 bg-rose-500/[0.06]">
              <span className="text-rose-400 font-bold shrink-0 select-none">-</span>
              <span className="text-rose-200 break-all shrink-0 min-w-[8rem] max-w-[40%]">{key}</span>
              <span className="text-rose-300/90 break-all flex-1">
                {typeof value === 'string' ? value : JSON.stringify(value)}
              </span>
            </div>
          ))}
          {modifiedEntries.map(([key, pair]) => (
            <div key={`mod-${key}`} className="px-3.5 py-2 bg-amber-500/[0.05] space-y-1">
              <div className="flex items-center gap-2 text-amber-200">
                <span className="text-amber-400 font-bold select-none">~</span>
                <span className="break-all font-medium">{key}</span>
              </div>
              <div className="grid sm:grid-cols-2 gap-2 pl-5">
                <div className="rounded border border-rose-500/20 bg-rose-500/[0.06] px-2 py-1 text-rose-200/90 break-all">
                  <span className="text-[10px] uppercase text-rose-400 mr-1.5">left</span>
                  {typeof pair?.left === 'string' ? pair.left : JSON.stringify(pair?.left)}
                </div>
                <div className="rounded border border-emerald-500/20 bg-emerald-500/[0.06] px-2 py-1 text-emerald-200/90 break-all">
                  <span className="text-[10px] uppercase text-emerald-400 mr-1.5">right</span>
                  {typeof pair?.right === 'string' ? pair.right : JSON.stringify(pair?.right)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CompareModal({ open, onClose, diff, leftEventId, rightEventId, loading }) {
  const [filter, setFilter] = useState('all');

  const showHeaders = filter === 'all' || filter === 'headers';
  const showBody = filter === 'all' || filter === 'body';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Compare events"
      description={`Left: #${shortId(leftEventId, 10)}  vs  Right: #${shortId(rightEventId, 10)}`}
      maxWidth="max-w-4xl"
      footer={
        <Button variant="secondary" onClick={onClose}>
          <X className="w-3.5 h-3.5" />
          Close
        </Button>
      }
    >
      {loading ? (
        <div className="py-12 text-center font-mono text-xs text-slate-400">
          Computing structural diff…
        </div>
      ) : !diff ? (
        <div className="py-12 text-center font-mono text-xs text-slate-500">
          No diff data available.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] text-slate-400">
              <GitCompare className="w-3.5 h-3.5 text-sky-400" />
              <span>Green = added in right · Red = removed · Amber = modified</span>
            </div>
            <div className="inline-flex rounded-md border border-[#2b374d] bg-[#090c12] p-0.5 text-[11px] font-mono">
              {['all', 'body', 'headers'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-2.5 py-1 rounded capitalize transition-colors ${
                    filter === tab ? 'bg-[#1a2436] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {showBody && <DiffSection title="Body Diff" diff={diff.bodyDiff} />}
          {showHeaders && <DiffSection title="Headers Diff" diff={diff.headersDiff} />}
        </div>
      )}
    </Modal>
  );
}
