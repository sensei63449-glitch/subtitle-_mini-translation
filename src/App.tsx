import { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExtensionStudioView } from './components/ExtensionStudioView';
import { LevelTestView } from './components/LevelTestView';
import { OfflineIndicator } from './components/PWAInstallButton';
import { ProgressView } from './components/ProgressView';
import { TopBar } from './components/TopBar';
import { WatchWorkspace } from './components/WatchWorkspace';
import { LearnerProvider, useLearner } from './context/LearnerContext';
import type { AppView } from './types';

function AppShell() {
  const [activeView, setActiveView] = useState<AppView>('watch');
  const { toastMessage } = useLearner();

  return (
    <div className="min-h-screen bg-[#0B0C0E] text-[#F3F4F6] flex flex-col pb-16 md:pb-0">
      <TopBar activeView={activeView} onNavigate={setActiveView} />

      <main className="flex-1">
        {activeView === 'watch' && <WatchWorkspace onNavigate={setActiveView} />}
        {activeView === 'test' && <LevelTestView onNavigate={setActiveView} />}
        {activeView === 'progress' && <ProgressView onNavigate={setActiveView} />}
        {activeView === 'extension' && <ExtensionStudioView onNavigate={setActiveView} />}
      </main>

      <OfflineIndicator />

      {/* Non-intrusive completion & feedback toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-5 right-4 sm:right-5 z-50 max-w-sm bg-[#1C1F24] border border-white/15 text-zinc-100 text-xs font-medium px-4 py-3 rounded-lg shadow-2xl"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LearnerProvider>
        <AppShell />
      </LearnerProvider>
    </ErrorBoundary>
  );
}
