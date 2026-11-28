import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  mfeName: string;
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class MfeErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'Error inesperado en el micro-frontend.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[Shell ErrorBoundary · ${this.props.mfeName}]`, error, info.componentStack);
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-white rounded-xl border border-red-200 p-8 text-center max-w-lg mx-auto my-8">
          <AlertTriangle className="w-8 h-8 text-red-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900">
            Fallo aislado en el micro-frontend "{this.props.mfeName}"
          </h3>
          <p className="text-sm text-slate-600 mt-1.5">
            El contenedor Shell y los demás módulos siguen operando con normalidad.
          </p>
          <p className="mt-2 text-xs font-mono text-red-700 bg-red-50 border border-red-100 rounded-lg p-2.5">
            {this.state.errorMessage}
          </p>
          <button
            type="button"
            onClick={this.handleRetry}
            className="mt-4 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-2"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reintentar montaje del módulo</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
