import type { ObjectShape } from '@/core/model/schema';
import { withAlpha } from '@/lib/format';
import { canvasTheme } from '@/styles/theme';
import { mapIconPath } from './mapIcons';
import { SHAPE_FILL_ALPHA } from './typeStyle';

/** Small preview of an object type: its shape, color and icon, as drawn on the map. */
export function TypeSwatch({ shape, color, icon, size = 20 }: { shape: ObjectShape; color: string; icon: string; size?: number }) {
  const path = mapIconPath(icon);
  const fill = withAlpha(color, Math.max(SHAPE_FILL_ALPHA[shape], 0.2));
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      {shape === 'marker' ? (
        <circle cx="12" cy="12" r="10.5" fill={fill} stroke={color} strokeWidth="1.5" />
      ) : (
        <rect
          x="1.5"
          y="3.5"
          width="21"
          height="17"
          rx="1.5"
          fill={fill}
          stroke={color}
          strokeWidth="1.5"
          strokeDasharray={shape === 'zone' ? '3 2' : undefined}
        />
      )}
      {path && (
        <g transform="translate(5.5 5.5) scale(0.54)">
          <path
            d={path}
            fill="none"
            stroke={shape === 'marker' ? canvasTheme.noteText : color}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
    </svg>
  );
}
