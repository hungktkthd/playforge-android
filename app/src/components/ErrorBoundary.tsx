import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Đã xảy ra sự cố hiển thị không mong muốn.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('[PlayForge ErrorBoundary]', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen w-full bg-[#090B14] text-slate-100 flex flex-col items-center justify-center p-6 text-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-400/50 flex items-center justify-center">
          <AlertTriangle className="w-8 h-8 text-rose-400" />
        </div>
        <div className="space-y-1 max-w-sm">
          <h1 className="text-xl font-black text-white">PlayForge gặp sự cố</h1>
          <p className="text-xs text-slate-300 leading-relaxed">{this.state.message}</p>
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn-3d px-6 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-violet-600 text-white font-black text-sm flex items-center gap-2"
        >
          <RotateCcw className="w-4 h-4" /> Tải lại PlayForge
        </button>
      </div>
    );
  }
}
