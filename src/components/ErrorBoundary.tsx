import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = 'Ocorreu um erro inesperado ao carregar seus dados.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.includes('Quota exceeded')) {
          readable = 'A cota diária do banco de dados foi atingida. Tente novamente amanhã.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          readable = 'Sem permissão para acessar este registro. Verifique se você está conectado na sua conta.';
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      readable = error.message || readable;
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ErrorBoundary capturou:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#f6f7f9] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#e4e7ec] rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-xl bg-red-50 text-red-700 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-[#0f172a] mb-2">Algo saiu do esperado</h1>
            <p className="text-sm text-[#556070] mb-6 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-[#0f2544] text-white text-sm font-semibold hover:bg-[#17345e] transition-colors cursor-pointer"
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
