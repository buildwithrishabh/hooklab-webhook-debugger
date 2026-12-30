import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../components/ui/Button.jsx';

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#090c12] px-6 text-center">
      <p className="font-mono text-xs uppercase tracking-widest text-emerald-400">404</p>
      <h1 className="mt-2 text-2xl font-semibold text-white">Page not found</h1>
      <p className="mt-2 text-sm text-slate-400 max-w-sm">
        The route you requested doesn&apos;t exist in HookLab.
      </p>
      <Link to="/dashboard" className="mt-6">
        <Button variant="secondary" size="sm">
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Endpoints
        </Button>
      </Link>
    </div>
  );
}
