export interface Point {
  x: number;
  y: number;
}

/** Axis-aligned rectangle described by its center, like MapObject. */
export interface CenterRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
