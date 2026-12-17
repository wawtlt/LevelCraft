import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from './Icon';

interface IconButtonProps {
  icon: IconName;
  /** Accessible name and tooltip. */
  label: string;
  onClick?: () => void;
  /** Toggle / tool state. Rendered as aria-pressed when defined. */
  active?: boolean;
  /** Placeholder for a feature from a later phase: disabled, tooltip says so. */
  notImplemented?: boolean;
  disabled?: boolean;
}

export function IconButton({ icon, label, onClick, active, notImplemented, disabled }: IconButtonProps) {
  const { t } = useTranslation();
  const isDisabled = Boolean(disabled || notImplemented);
  const title = notImplemented ? t('common.notImplemented', { label }) : label;

  return (
    <button
      type="button"
      aria-label={label}
      title={title}
      aria-pressed={active}
      disabled={isDisabled}
      onClick={onClick}
      className={[
        'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-35',
        active
          ? 'bg-accent-soft text-accent'
          : 'text-fg-muted enabled:hover:bg-panel-raised enabled:hover:text-fg',
      ].join(' ')}
    >
      <Icon name={icon} />
    </button>
  );
}
