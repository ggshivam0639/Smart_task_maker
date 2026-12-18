import { useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { NAV_ITEMS, NAV_SECTIONS } from '../../lib/navigation.js';
import { cn } from '../../lib/utils.js';
import { Button } from '../ui/button.jsx';
import { Tooltip } from '../ui/tooltip.jsx';

function Brand({ collapsed }) {
  if (collapsed) {
    return (
      <div className="flex h-16 shrink-0 items-center justify-center">
        <img
          src="/brand/stm-sidebar-collapsed.svg"
          alt="Smart Task Maker"
          width="36"
          height="36"
          className="size-9"
        />
      </div>
    );
  }

  return (
    <div className="flex h-16 shrink-0 items-center px-3">
      <img
        src="/brand/stm-sidebar.svg"
        alt="Smart Task Maker"
        width="196"
        height="56"
        className="h-14 w-auto dark:hidden"
      />
      <img
        src="/brand/stm-sidebar-dark.svg"
        alt="Smart Task Maker"
        width="196"
        height="56"
        className="hidden h-14 w-auto dark:block"
      />
    </div>
  );
}

function NavContent({ collapsed, onNavigate }) {
  return (
    <nav
      aria-label="Main navigation"
      className={cn(
        'flex-1 px-3 pb-3 pt-1',
        collapsed ? 'overflow-visible' : 'min-h-0 overflow-y-auto',
      )}
    >
      {NAV_SECTIONS.map((section, index) => {
        const items = NAV_ITEMS.filter((item) => item.section === section.id);

        return (
          <div
            key={section.id}
            className={cn(
              index > 0 &&
                (collapsed
                  ? 'mt-3 border-t border-border/70 pt-3'
                  : 'mt-4 border-t border-border/60 pt-4'),
            )}
          >
            {!collapsed && (
              <p className="mb-1.5 px-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {section.label}
              </p>
            )}

            <ul className="space-y-0.5">
              {items.map(({ to, label, icon: Icon, end }) => {
                const link = (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'relative flex h-9 items-center gap-3 rounded-lg px-3 text-sm transition-[background-color,color] duration-150',
                        isActive
                          ? 'bg-primary/[0.09] font-semibold text-primary'
                          : 'font-medium text-muted-foreground hover:bg-muted/80 hover:text-foreground',
                        isActive &&
                          'before:absolute before:left-0 before:top-1/2 before:h-4 before:w-[2px] before:-translate-y-1/2 before:rounded-full before:bg-primary',
                        collapsed && 'mx-auto h-10 w-10 justify-center rounded-xl px-0',
                      )
                    }
                  >
                    <Icon className="size-[18px] shrink-0" strokeWidth={1.8} aria-hidden="true" />
                    {!collapsed && <span className="truncate">{label}</span>}
                  </NavLink>
                );

                return (
                  <li key={to} className={cn(collapsed && 'flex justify-center')}>
                    {collapsed ? (
                      <Tooltip label={label} side="right">
                        {link}
                      </Tooltip>
                    ) : (
                      link
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

export default function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, onCloseMobile }) {
  const closeRef = useRef(null);

  useEffect(() => {
    if (!mobileOpen) return undefined;

    const onKeyDown = (event) => {
      if (event.key === 'Escape') onCloseMobile();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    closeRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border/70 bg-sidebar transition-[width] duration-200 ease-out md:flex',
          collapsed ? 'w-[72px]' : 'w-60',
        )}
      >
        <Brand collapsed={collapsed} />
        <NavContent collapsed={collapsed} />
        <div className="border-t border-border/70 p-3">
          <Button
            variant="ghost"
            size={collapsed ? 'icon' : 'sm'}
            className={cn(
              'w-full justify-start text-muted-foreground hover:text-foreground',
              collapsed ? 'mx-auto' : 'justify-start',
            )}
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : undefined}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            {!collapsed && <span className="text-xs">Collapse sidebar</span>}
          </Button>
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 animate-[overlay-in_150ms_ease-out] bg-foreground/45 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
            className="absolute inset-y-0 left-0 flex w-72 max-w-[86vw] animate-[drawer-in_200ms_cubic-bezier(0.16,1,0.3,1)] flex-col border-r border-border/80 bg-sidebar shadow-[var(--shadow-pop)]"
          >
            <div className="flex items-center justify-between pr-3">
              <Brand />
              <Button
                ref={closeRef}
                variant="ghost"
                size="icon"
                onClick={onCloseMobile}
                aria-label="Close navigation"
              >
                <X />
              </Button>
            </div>
            <NavContent collapsed={false} onNavigate={onCloseMobile} />
            <div className="border-t border-border/70 px-4 py-3">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Your private workspace. Everything stays in one place.
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
