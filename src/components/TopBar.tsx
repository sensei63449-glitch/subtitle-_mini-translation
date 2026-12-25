import { GraduationCap, HardDriveDownload, PlaySquare, TrendingUp, Wrench } from 'lucide-react';
import { useLearner } from '../context/LearnerContext';
import type { AppView } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string; shortLabel: string }> = [
  { id: 'watch', label: 'Watch', shortLabel: 'Watch' },
  { id: 'test', label: 'Level Test', shortLabel: 'Test' },
  { id: 'progress', label: 'Progress', shortLabel: 'Progress' },
  { id: 'extension', label: 'Tools & Sync', shortLabel: 'Tools' },
];

export function TopBar({ activeView, onNavigate }: TopBarProps) {
  const { exportLocalBackup } = useLearner();

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#0B0C0E]/95 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-6 sm:gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('watch')}
            className="font-display text-xl font-bold tracking-tight text-white hover:text-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            SubGloss
          </button>

          {/* Zone 2: 4 clean single-line text navigation links (desktop & tablet) */}
          <nav className="hidden md:flex items-center gap-8" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-amber-500 rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action (Install Offline App if installable, or Export Sync File) */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="sm:hidden">
              <PWAInstallButton variant="compact" />
            </div>
            <button
              type="button"
              onClick={exportLocalBackup}
              title="Export subgloss-sync.json for local backup or extension sync"
              className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-zinc-200 bg-[#141619] border border-white/10 rounded-lg hover:border-amber-500/50 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HardDriveDownload className="w-3.5 h-3.5 text-amber-400" />
              Export Sync
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Thumb-Zone Bottom Tab Bar (< 768px) — compact 56px height keeps total sticky <= 15% */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B0C0E]/95 backdrop-blur-md border-t border-white/[0.08]"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-4 h-14">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            const Icon =
              item.id === 'watch'
                ? PlaySquare
                : item.id === 'test'
                  ? GraduationCap
                  : item.id === 'progress'
                    ? TrendingUp
                    : Wrench;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  isActive ? 'text-amber-400' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium whitespace-nowrap">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
