import { Group, Shape } from 'react-konva';
import { imageRectInBox } from '@/core/geometry/imageFit';
import type { MapObject, ObjectImage, PixelAsset } from '@/core/model/schema';

/**
 * An object's picture on the canvas (world layer, map units). Drawn in the object's own frame,
 * so it follows the object's position, size and rotation exactly; the picture's offset, scale
 * and rotation are applied inside that frame.
 */
export function ObjectPicture({
  object,
  picture,
  asset,
  image,
}: {
  object: MapObject;
  picture: ObjectImage;
  asset: PixelAsset;
  image: HTMLImageElement;
}) {
  const rect = imageRectInBox(object.width, object.height, asset.width, asset.height, picture);
  const clip = picture.clip
    ? { clipX: -object.width / 2, clipY: -object.height / 2, clipWidth: object.width, clipHeight: object.height }
    : {};
  return (
    <Group x={object.x} y={object.y} rotation={object.rotation} opacity={picture.opacity} listening={false} {...clip}>
      <Shape
        x={picture.offsetX}
        y={picture.offsetY}
        rotation={picture.rotation}
        listening={false}
        perfectDrawEnabled={false}
        sceneFunc={(context) => {
          const native = context._context;
          // Pixel art stays crisp when zoomed in; photos and painted art are smoothed.
          native.imageSmoothingEnabled = !asset.pixelated;
          native.drawImage(image, rect.x - picture.offsetX, rect.y - picture.offsetY, rect.width, rect.height);
        }}
      />
    </Group>
  );
}
