import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let readable = 'Ocorreu um erro inesperado ao renderizar o aplicativo.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed?.error) readable = String(parsed.error);
    } catch {
      if (error.message) readable = error.message;
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error) {
    console.error('UI ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090B0E] text-[#F8FAFC] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#11141B] border border-[#1E2430] rounded-xl p-6 text-center space-y-4">
            <div className="w-11 h-11 rounded-lg bg-[#F7931A]/10 text-[#F7931A] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-semibold">Algo saiu do esperado</h1>
            <p className="text-sm text-[#94A3B8] leading-relaxed">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F7931A] text-[#090B0E] font-semibold text-sm hover:bg-[#FF9F2E] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Recarregar aplicativo
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
