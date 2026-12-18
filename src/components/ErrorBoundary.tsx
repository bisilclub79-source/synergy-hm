import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let msg = error.message || '예기치 않은 오류가 발생했습니다.';
    try {
      const parsed = JSON.parse(msg);
      if (parsed?.error && parsed?.operationType) {
        if (String(parsed.error).toLowerCase().includes('permission')) {
          msg = `접근 권한이 부족합니다 (${parsed.operationType} · ${parsed.path || 'unknown'}). 로그인 상태 또는 관리자 권한을 확인해 주세요.`;
        } else {
          msg = parsed.error;
        }
      }
    } catch {
      // plain error string
    }
    return { hasError: true, message: msg };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-gray-200 rounded-2xl p-8 shadow-sm text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-full bg-red-50 text-red-600 flex items-center justify-center font-bold text-lg">!</div>
          <h1 className="text-lg font-bold text-gray-900">화면을 표시하는 중 문제가 발생했습니다</h1>
          <p className="text-sm text-gray-600 leading-relaxed break-words">{this.state.message}</p>
          <div className="flex justify-center gap-2 pt-2">
            <button
              onClick={() => window.location.reload()}
              className="h-10 px-5 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-black"
            >
              새로고침
            </button>
            <a
              href="/"
              className="h-10 px-5 rounded-xl border border-gray-300 text-gray-700 text-sm font-semibold flex items-center hover:bg-gray-50"
            >
              홈으로
            </a>
          </div>
        </div>
      </div>
    );
  }
}
