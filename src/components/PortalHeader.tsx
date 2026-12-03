import { useState, useRef, useEffect } from 'react';
import { useFarmEase } from '../store/FarmEaseContext';

export interface NavTab {
  id: string;
  label: string;
}

interface PortalHeaderProps {
  portalLabel: string;
  navItems: NavTab[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  showLanguageToggle?: boolean;
  languageLabel?: string;
  signOutLabel?: string;
}

export function PortalHeader({
  portalLabel,
  navItems,
  activeTab,
  onSelectTab,
  showLanguageToggle = false,
  languageLabel = 'EN / मराठी',
  signOutLabel = 'Sign out',
}: PortalHeaderProps) {
  const { users, currentUser, signInAsUser, signOut, toggleLanguage } = useFarmEase();
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    }
    if (switcherOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [switcherOpen]);

  return (
    <header className="bg-surface-container-lowest border-b border-outline-variant sticky top-0 z-20">
      <div className="max-w-5xl mx-auto px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => onSelectTab(navItems[0]?.id ?? 'home')}
            className="flex items-center gap-gutter-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded cursor-pointer"
          >
            <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-primary text-on-primary shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                agriculture
              </span>
            </span>
            <span className="font-headline text-headline-md font-bold text-on-surface whitespace-nowrap">
              FarmEase
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSwitcherOpen((o) => !o)}
            aria-expanded={switcherOpen}
            aria-haspopup="menu"
            title="Switch portal role"
            className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded-full bg-surface-container-low border border-outline-variant font-label text-label-sm font-semibold text-on-surface-variant hover:border-primary hover:text-on-surface transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{portalLabel}</span>
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              expand_more
            </span>
          </button>

          {switcherOpen && (
            <div
              role="menu"
              aria-label="Switch FarmEase portal"
              className="absolute left-0 top-full mt-2 w-72 bg-surface-container-lowest border border-outline-variant rounded-md shadow-lg p-2 z-30 flex flex-col gap-1"
            >
              <div className="px-2 py-1 font-label text-label-sm font-semibold text-on-surface-variant">
                Switch active portal persona
              </div>
              {users.map((u) => {
                const isCurrent = currentUser?.id === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      signInAsUser(u.id);
                      setSwitcherOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-surface-variant text-on-surface font-semibold'
                        : 'hover:bg-surface-container-low text-on-surface'
                    }`}
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-body text-body-md truncate">{u.name}</span>
                      <span className="font-label text-label-sm text-on-surface-variant truncate">
                        {u.tenantLabel}
                      </span>
                    </div>
                    {isCurrent && (
                      <span className="material-symbols-outlined text-primary text-[18px]" aria-hidden="true">
                        check_circle
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <nav aria-label="Portal navigation" className="flex flex-wrap items-center gap-gutter-sm">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectTab(item.id)}
                className={`inline-flex items-center min-h-[44px] px-gutter-md rounded font-label text-label-lg font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  isActive
                    ? 'bg-surface-variant text-on-surface'
                    : 'text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                <span>{item.label}</span>
              </button>
            );
          })}

          {showLanguageToggle && (
            <button
              type="button"
              onClick={toggleLanguage}
              className="inline-flex items-center gap-gutter-xs min-h-[44px] px-gutter-md rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-sm font-semibold hover:bg-surface-container-low transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                translate
              </span>
              <span>{languageLabel}</span>
            </button>
          )}

          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-gutter-xs min-h-[44px] px-gutter-md rounded text-on-surface-variant hover:bg-surface-container-low font-label text-label-lg font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              logout
            </span>
            <span>{signOutLabel}</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
