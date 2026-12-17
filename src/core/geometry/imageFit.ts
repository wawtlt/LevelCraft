import type { ImageFit } from '../model/schema';

/** Rectangle in an object's local frame (origin = object center), map units, before rotation. */
export interface LocalRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImagePlacement {
  fit: ImageFit;
  offsetX: number;
  offsetY: number;
  scale: number;
}

/**
 * Where a picture of `imageWidth × imageHeight` pixels is drawn inside a `boxWidth × boxHeight`
 * object: stretch fills the box exactly, contain fits inside keeping the aspect ratio, cover
 * fills the box keeping the aspect ratio (overflowing on one side). Then `scale` grows or
 * shrinks it around its center and the offset shifts it.
 * The result is centered on (offsetX, offsetY) — the picture's own rotation is applied around
 * that center by the renderer.
 */
export function imageRectInBox(
  boxWidth: number,
  boxHeight: number,
  imageWidth: number,
  imageHeight: number,
  placement: ImagePlacement,
): LocalRect {
  let width = boxWidth;
  let height = boxHeight;
  if (placement.fit !== 'stretch' && imageWidth > 0 && imageHeight > 0) {
    const ratio = imageWidth / imageHeight;
    const boxRatio = boxWidth / boxHeight;
    const widthLimited = placement.fit === 'contain' ? ratio > boxRatio : ratio < boxRatio;
    if (widthLimited) {
      width = boxWidth;
      height = boxWidth / ratio;
    } else {
      height = boxHeight;
      width = boxHeight * ratio;
    }
  }
  width *= placement.scale;
  height *= placement.scale;
  return { x: placement.offsetX - width / 2, y: placement.offsetY - height / 2, width, height };
}
