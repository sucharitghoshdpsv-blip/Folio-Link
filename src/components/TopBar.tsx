import { ShieldCheck } from 'lucide-react';
import { ThemeTokens } from '../data/themes';
import { WorkspaceTab } from '../types/portfolio';

interface TopBarProps {
  activeTab: WorkspaceTab;
  isOwner: boolean;
  onSelectTab: (tab: WorkspaceTab) => void;
  onLockOwner: () => void;
  theme: ThemeTokens;
  darkMode: boolean;
}

export function TopBar({
  activeTab,
  isOwner,
  onSelectTab,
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
      ]
    : [{ id: WorkspaceTab.Portfolio, label: 'Bio Hub' }];

  return (
    <div
      className={`border-t backdrop-blur-md transition-colors duration-200 ${palette.surface} ${palette.border}`}
    >
      <div
        style={{ width: '100%', maxWidth: 927, padding: '11px 12px' }}
        className="mx-auto flex items-center justify-between gap-3 sm:gap-8"
      >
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

        {/* Zone 3: Lock Studio CTA (visible only when signed in as owner) */}
        {isOwner && (
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onLockOwner}
              className={`inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-transform duration-150 active:scale-[0.98] ${theme.radiusClass} ${palette.accentBg} ${palette.accentSolidText}`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Lock Insights</span>
              <span className="sm:hidden">Lock</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
