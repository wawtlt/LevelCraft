import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/ui/Icon';

interface PanelSectionProps {
  title: string;
  /** Replaces the icon and title (e.g. tabs); `title` then only labels the section. */
  heading?: ReactNode;
  icon: IconName;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function PanelSection({ title, heading, icon, actions, children, className }: PanelSectionProps) {
  return (
    <section aria-label={heading ? title : undefined} className={['flex min-h-0 flex-col', className].filter(Boolean).join(' ')}>
      {/* A div, not <header>: some browsers expose a nested <header> as a page-level banner. */}
      <div className={`flex h-9 shrink-0 items-center gap-2 border-b border-line ${heading ? 'pr-2 pl-1' : 'px-3'}`}>
        {heading ?? (
          <>
            <Icon name={icon} size={14} className="text-fg-subtle" />
            <h2 className="flex-1 text-[11px] font-semibold tracking-wider text-fg-muted uppercase">{title}</h2>
          </>
        )}
        {actions}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">{children}</div>
    </section>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="px-3 py-4 text-xs leading-relaxed text-fg-subtle">{children}</p>;
}
