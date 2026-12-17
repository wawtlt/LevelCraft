import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, PanelSection } from '@/components/layout/PanelSection';
import { TextField } from '@/components/ui/Fields';
import { IconButton } from '@/components/ui/IconButton';
import { snapPoint } from '@/core/geometry/snap';
import { BASE_SCALE, screenToWorld } from '@/core/geometry/viewport';
import { assetUsage } from '@/core/model/assets';
import { createId } from '@/core/model/project';
import type { PixelAsset } from '@/core/model/schema';
import { useViewportStore } from '@/features/canvas/viewportStore';
import { useSelectionStore } from '@/features/selection/selectionStore';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore } from '@/stores/uiStore';
import { ImageImportFailure, importImageFile, MAX_IMAGE_BYTES, MAX_IMAGE_SIDE, useImageEntry } from './imageStore';

const ACCEPT = 'image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg';

/** Small preview on a checkerboard (so transparent pixels are visible). */
export function AssetThumbnail({ asset, size = 32 }: { asset: PixelAsset; size?: number }) {
  const entry = useImageEntry(asset.blobId);
  return (
    <span
      className="grid shrink-0 place-items-center overflow-hidden rounded border border-line bg-[repeating-conic-gradient(#2a3140_0%_25%,#1c222d_0%_50%)] bg-[length:8px_8px]"
      style={{ width: size, height: size }}
    >
      {entry?.status === 'ready' ? (
        <img
          src={entry.url}
          alt=""
          className="max-h-full max-w-full object-contain"
          style={{ imageRendering: asset.pixelated ? 'pixelated' : 'auto' }}
        />
      ) : entry?.status === 'missing' ? (
        <span className="text-xs text-amber-400" aria-hidden="true">
          !
        </span>
      ) : null}
    </span>
  );
}

function AssetRow({ asset, onReplace, onError }: { asset: PixelAsset; onReplace: () => void; onError: (message: string) => void }) {
  const { t } = useTranslation();
  const project = useProjectStore((s) => s.project);
  const selectedObjectIds = useSelectionStore((s) => s.selection.objectIds);
  const entry = useImageEntry(asset.blobId);
  const usage = assetUsage(project, asset.id);
  const store = useProjectStore.getState;

  const place = () => {
    const { viewport, canvasSize } = useViewportStore.getState();
    const center = screenToWorld(viewport, { x: canvasSize.width / 2, y: canvasSize.height / 2 });
    const { snapToGrid } = useUiStore.getState();
    const point = snapPoint(center, store().project.grid.size, snapToGrid);
    try {
      // 1 image pixel = 1 screen pixel at 100% zoom.
      const object = store().addImageObject(
        { x: point.x, y: point.y, width: asset.width / BASE_SCALE, height: asset.height / BASE_SCALE },
        asset,
      );
      useSelectionStore.getState().select({ objectIds: [object.id], stops: [] });
    } catch (error) {
      onError(String(error));
    }
  };

  return (
    <li data-testid="asset-item" data-asset-id={asset.id} className="flex flex-col gap-1.5 border-b border-line px-3 py-2">
      <div className="flex items-center gap-2">
        <AssetThumbnail asset={asset} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <TextField label={t('assets.name')} value={asset.name} onCommit={(name) => store().updateAsset(asset.id, { name })} />
          <span className="truncate font-mono text-[10px] text-fg-subtle">
            {t('assets.info', { w: asset.width, h: asset.height })} · {usage > 0 ? t('assets.usage', { n: usage }) : t('assets.unused')}
          </span>
        </div>
      </div>
      {entry?.status === 'missing' && (
        <p role="status" className="text-[11px] text-amber-400">
          {t('assets.missing')}
        </p>
      )}
      <div className="flex items-center gap-0.5">
        <IconButton
          icon="target"
          label={t('assets.assign')}
          disabled={selectedObjectIds.length === 0}
          onClick={() => store().assignImage(selectedObjectIds, asset.id)}
        />
        <IconButton icon="plus" label={t('assets.place')} onClick={place} />
        <IconButton icon="refresh" label={t('assets.replace')} onClick={onReplace} />
        <IconButton
          icon="grid"
          label={t('assets.pixelated')}
          active={asset.pixelated}
          onClick={() => store().updateAsset(asset.id, { pixelated: !asset.pixelated })}
        />
        <span className="flex-1" />
        <IconButton icon="trash" label={t('assets.delete')} onClick={() => store().removeAsset(asset.id)} />
      </div>
    </li>
  );
}

/**
 * The project's picture library: import (button or drop), rename, replace, delete, assign to
 * the selected objects or place as a new object. Every change is one undo step.
 */
export function AssetLibraryPanel({ className, heading }: { className?: string; heading?: ReactNode }) {
  const { t } = useTranslation();
  const assets = useProjectStore((s) => s.project.assets);
  const fileInput = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);

  const describe = (error: unknown, name: string) => {
    if (error instanceof ImageImportFailure) {
      return t(`assets.errors.${error.reason}`, { name, mb: MAX_IMAGE_BYTES / 1024 / 1024, px: MAX_IMAGE_SIDE });
    }
    console.error('Image import failed', error);
    return t('assets.errors.storage', { name });
  };

  const importFiles = async (files: readonly File[]) => {
    const problems: string[] = [];
    for (const file of files) {
      try {
        const projectId = useProjectStore.getState().project.id;
        const image = await importImageFile(file, projectId);
        useProjectStore.getState().addAsset({
          id: createId(),
          name: image.name,
          blobId: image.blobId,
          mimeType: image.mimeType,
          width: image.width,
          height: image.height,
          // Small images are almost always pixel art: keep them crisp.
          pixelated: image.mimeType !== 'image/svg+xml' && Math.max(image.width, image.height) <= 256,
        });
      } catch (error) {
        problems.push(describe(error, file.name));
      }
    }
    setErrors(problems);
  };

  const replace = async (file: File) => {
    const assetId = replaceTarget.current;
    replaceTarget.current = null;
    if (!assetId) return;
    try {
      const image = await importImageFile(file, useProjectStore.getState().project.id);
      useProjectStore.getState().replaceAssetImage(assetId, image);
      setErrors([]);
    } catch (error) {
      setErrors([describe(error, file.name)]);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void importFiles([...e.dataTransfer.files]);
  };

  return (
    <PanelSection
      title={t('assets.title')}
      heading={heading}
      icon="image"
      className={className}
      actions={<IconButton icon="plus" label={t('assets.import')} onClick={() => fileInput.current?.click()} />}
    >
      <div
        data-testid="asset-library"
        className={['min-h-full', dragging ? 'bg-accent-soft outline-1 -outline-offset-4 outline-accent outline-dashed' : ''].join(' ')}
        onDragOver={(e) => {
          if (![...e.dataTransfer.types].includes('Files')) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          ref={fileInput}
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          data-testid="asset-import-input"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            void importFiles(files);
          }}
        />
        <input
          ref={replaceInput}
          type="file"
          accept={ACCEPT}
          className="hidden"
          data-testid="asset-replace-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void replace(file);
          }}
        />
        {errors.length > 0 && (
          <ul role="alert" className="border-b border-line px-3 py-2 text-[11px] text-red-400">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        )}
        {assets.length === 0 ? (
          <EmptyState>{dragging ? t('assets.dropHint') : t('assets.empty')}</EmptyState>
        ) : (
          <ul aria-label={t('assets.title')}>
            {assets.map((asset) => (
              <AssetRow
                key={asset.id}
                asset={asset}
                onError={(message) => setErrors([message])}
                onReplace={() => {
                  replaceTarget.current = asset.id;
                  replaceInput.current?.click();
                }}
              />
            ))}
          </ul>
        )}
      </div>
    </PanelSection>
  );
}
