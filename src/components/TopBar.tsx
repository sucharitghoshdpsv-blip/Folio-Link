import { Lock, ShieldCheck } from 'lucide-react';
import { ThemeTokens } from '../data/themes';
import { WorkspaceTab } from '../types/portfolio';

interface TopBarProps {
  brandName: string;
  activeTab: WorkspaceTab;
  isOwner: boolean;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenOwnerAuth: () => void;
  onLockOwner: () => void;
  theme: ThemeTokens;
  darkMode: boolean;
}

export function TopBar({
  brandName,
  activeTab,
  isOwner,
  onSelectTab,
  onOpenOwnerAuth,
  onLockOwner,
  theme,
  darkMode,
}: TopBarProps) {
  const palette = darkMode ? theme.dark : theme.light;

  const navItems: Array<{ id: WorkspaceTab; label: string; shortLabel?: string }> = isOwner
    ? [
        { id: WorkspaceTab.Portfolio, label: 'Bio Hub', shortLabel: 'Bio' },
        { id: WorkspaceTab.Analytics, label: 'Insights', shortLabel: 'Insights' },
        { id: WorkspaceTab.Customize, label: 'Link Dropper', shortLabel: 'Dropper' },
        { id: WorkspaceTab.Share, label: 'Share & QR', shortLabel: 'QR' },
      ]
    : [
        { id: WorkspaceTab.Portfolio, label: 'Bio Hub' },
        { id: WorkspaceTab.Share, label: 'Share & QR', shortLabel: 'QR' },
      ];

  return (
    <header
      className={`sticky top-0 z-30 border-b backdrop-blur-md transition-colors duration-200 ${palette.surface} ${palette.border}`}
    >
      <div className="mx-auto flex max-w-[1160px] items-center justify-between gap-3 px-4 py-3 sm:gap-8 sm:px-6">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab(WorkspaceTab.Portfolio)}
          className={`text-left text-sm sm:text-base font-semibold tracking-tight whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 ${theme.displayFontClass} ${palette.textPrimary}`}
        >
          {brandName}
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Primary workspace navigation"
          className="flex items-center gap-3 sm:gap-6"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 ${
                  isActive
                    ? `${palette.textPrimary} underline decoration-2 underline-offset-8`
                    : `${palette.textSecondary} hover:opacity-80`
                }`}
              >
                {item.shortLabel ? (
                  <>
                    <span className="sm:hidden">{item.shortLabel}</span>
                    <span className="hidden sm:inline">{item.label}</span>
                  </>
                ) : (
                  item.label
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Owner Studio / Lock Studio CTA */}
        <div className="flex items-center shrink-0">
          {isOwner ? (
            <button
              type="button"
              onClick={onLockOwner}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-transform duration-150 active:scale-[0.98] ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Lock Insights</span>
              <span className="sm:hidden">Lock</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenOwnerAuth}
              className={`inline-flex items-center gap-1.5 border px-3 sm:px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${palette.surfaceSubtle} ${palette.border} ${palette.textPrimary} ${theme.radiusClass}`}
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Owner Studio</span>
              <span className="sm:hidden">Owner</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
