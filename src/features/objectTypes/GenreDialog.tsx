import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DialogButton, Modal } from '@/components/ui/Modal';
import { GENRE_MODES, GENRES, isBuiltInGenre, modeId } from '@/core/kits/kits';
import { useProjectStore } from '@/stores/projectStore';
import { genreLabel, modeLabel } from './kitText';

function Chip({ label, pressed, onClick }: { label: string; pressed: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className="h-7 rounded-full border border-line px-2.5 text-xs text-fg-muted hover:border-line-strong hover:text-fg aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent"
    >
      {label}
    </button>
  );
}

function AddInput({ label, onAdd }: { label: string; onAdd: (value: string) => void }) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  return (
    <input
      type="text"
      aria-label={label}
      placeholder={t('genreDialog.customPlaceholder')}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || value.trim() === '') return;
        e.preventDefault();
        onAdd(value.trim());
        setValue('');
      }}
      className="h-7 w-full rounded-md border border-line bg-panel px-2 text-xs text-fg outline-none placeholder:text-fg-subtle focus:border-accent"
    />
  );
}

/**
 * Genres and game modes of the project. Both are optional and multiple; they only choose
 * which kits the object library offers (and document the design). Changes apply at once and
 * can be undone.
 */
export function GenreDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const genres = useProjectStore((s) => s.project.genres);
  const modes = useProjectStore((s) => s.project.modes);
  const { setGenres, setModes } = useProjectStore.getState();

  const toggle = (list: readonly string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
  const builtIn = genres.filter(isBuiltInGenre);
  const customGenres = genres.filter((g) => !isBuiltInGenre(g));
  const suggested = [...new Set(builtIn.flatMap((genre) => GENRE_MODES[genre].map((mode) => modeId(genre, mode))))];
  const otherModes = modes.filter((mode) => !suggested.includes(mode));

  return (
    <Modal
      open={open}
      title={t('genreDialog.title')}
      onClose={onClose}
      width="w-[32rem]"
      footer={
        <DialogButton primary onClick={onClose}>
          {t('typeEditor.done')}
        </DialogButton>
      }
    >
      <p className="mb-3 text-xs leading-relaxed text-fg-muted">{t('genreDialog.hint')}</p>
      <h3 className="mb-1.5 text-[11px] font-semibold tracking-wide text-fg-subtle uppercase">{t('genreDialog.genres')}</h3>
      <div role="group" aria-label={t('genreDialog.genres')} className="mb-2 flex flex-wrap gap-1.5">
        {GENRES.map((genre) => (
          <Chip key={genre} label={genreLabel(genre)} pressed={genres.includes(genre)} onClick={() => setGenres(toggle(genres, genre))} />
        ))}
        {customGenres.map((genre) => (
          <Chip key={genre} label={`${genre} ×`} pressed onClick={() => setGenres(toggle(genres, genre))} />
        ))}
      </div>
      <div className="mb-4">
        <AddInput label={t('genreDialog.custom')} onAdd={(value) => setGenres([...genres, value])} />
      </div>

      <h3 className="mb-1 text-[11px] font-semibold tracking-wide text-fg-subtle uppercase">{t('genreDialog.modes')}</h3>
      <p className="mb-1.5 text-[11px] text-fg-subtle">{t('genreDialog.modesHint')}</p>
      <div role="group" aria-label={t('genreDialog.modes')} className="mb-2 flex flex-wrap gap-1.5">
        {suggested.map((mode) => (
          <Chip key={mode} label={modeLabel(mode)} pressed={modes.includes(mode)} onClick={() => setModes(toggle(modes, mode))} />
        ))}
        {otherModes.map((mode) => (
          <Chip key={mode} label={`${modeLabel(mode)} ×`} pressed onClick={() => setModes(toggle(modes, mode))} />
        ))}
      </div>
      <AddInput label={`${t('genreDialog.modes')} — ${t('genreDialog.custom')}`} onAdd={(value) => setModes([...modes, value])} />
    </Modal>
  );
}
