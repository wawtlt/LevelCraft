import { useTranslation } from 'react-i18next';
import { FieldRow, NumberField, SelectField } from '@/components/ui/Fields';
import { normalizeDegrees } from '@/core/geometry/transform';
import { defaultObjectImage } from '@/core/model/assets';
import type { ImageFit, MapObject, ObjectImage } from '@/core/model/schema';
import { useProjectStore } from '@/stores/projectStore';
import { AssetThumbnail } from './AssetLibraryPanel';

const NONE = '';

/** "Picture" section of an object's properties: which image, and how it sits in the box. */
export function ObjectPictureFields({ object }: { object: MapObject }) {
  const { t } = useTranslation();
  const assets = useProjectStore((s) => s.project.assets);
  const image = object.image;
  const asset = image ? assets.find((a) => a.id === image.assetId) : undefined;
  const set = (patch: Partial<ObjectImage> | null) => useProjectStore.getState().setObjectImage(object.id, patch);

  const fits: ReadonlyArray<{ value: ImageFit; label: string }> = [
    { value: 'stretch', label: t('properties.fitStretch') },
    { value: 'contain', label: t('properties.fitContain') },
    { value: 'cover', label: t('properties.fitCover') },
  ];

  return (
    <>
      <FieldRow label={t('properties.pictureAsset')}>
        <div className="flex items-center gap-1.5">
          {asset && <AssetThumbnail asset={asset} size={28} />}
          <SelectField
            label={t('properties.pictureAsset')}
            testId="prop-picture"
            value={image?.assetId ?? NONE}
            options={[{ value: NONE, label: t('properties.pictureNone') }, ...assets.map((a) => ({ value: a.id, label: a.name }))]}
            onChange={(assetId) => set(assetId === NONE ? null : { assetId })}
          />
        </div>
      </FieldRow>
      {image && (
        <>
          <FieldRow label={t('properties.pictureFit')}>
            <SelectField label={t('properties.pictureFit')} testId="prop-picture-fit" value={image.fit} options={fits} onChange={(fit) => set({ fit })} />
          </FieldRow>
          <FieldRow label={t('properties.pictureOffset')}>
            <div className="grid grid-cols-2 gap-2">
              <NumberField label="X" testId="prop-picture-x" value={image.offsetX} onCommit={(offsetX) => set({ offsetX })} />
              <NumberField label="Y" testId="prop-picture-y" value={image.offsetY} onCommit={(offsetY) => set({ offsetY })} />
            </div>
          </FieldRow>
          <FieldRow label={t('properties.pictureScale')}>
            <NumberField label="×" testId="prop-picture-scale" value={image.scale} onCommit={(scale) => set({ scale })} />
          </FieldRow>
          <FieldRow label={t('properties.pictureRotation')}>
            <NumberField
              label="°"
              testId="prop-picture-rotation"
              value={image.rotation}
              onCommit={(deg) => set({ rotation: normalizeDegrees(deg) })}
            />
          </FieldRow>
          <FieldRow label={t('properties.pictureOpacity')}>
            <NumberField
              label="%"
              testId="prop-picture-opacity"
              value={Math.round(image.opacity * 100)}
              onCommit={(percent) => set({ opacity: Math.min(100, Math.max(0, percent)) / 100 })}
            />
          </FieldRow>
          <label className="flex items-center gap-2 text-xs text-fg-muted">
            <input
              type="checkbox"
              checked={image.clip}
              onChange={(e) => set({ clip: e.target.checked })}
              className="accent-accent"
            />
            {t('properties.pictureClip')}
          </label>
          <button
            type="button"
            onClick={() => set({ ...defaultObjectImage(image.assetId) })}
            className="h-7 rounded-md border border-line text-xs text-fg-muted hover:border-line-strong hover:text-fg"
          >
            {t('properties.pictureReset')}
          </button>
        </>
      )}
      <p className="text-[11px] leading-relaxed text-fg-subtle">{t('properties.pictureHint')}</p>
    </>
  );
}
