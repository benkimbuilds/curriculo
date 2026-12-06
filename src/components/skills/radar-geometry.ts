/** Geometry of the skill radar, in SVG user units. Axis 0 points up; the rest follow clockwise. */
export const RADAR_WIDTH = 400;
export const RADAR_HEIGHT = 300;
export const RADAR_RADIUS = 104;
/** Distance between the outer ring and the axis labels. */
export const RADAR_LABEL_GAP = 9;

const CENTER_X = RADAR_WIDTH / 2;
const CENTER_Y = RADAR_HEIGHT / 2;

export interface RadarPoint {
  x: number;
  y: number;
}

const round = (value: number) => Math.round(value * 100) / 100;

function angleOf(index: number, axisCount: number): number {
  return -Math.PI / 2 + (index * 2 * Math.PI) / axisCount;
}

function pointAt(angle: number, radius: number): RadarPoint {
  return { x: round(CENTER_X + radius * Math.cos(angle)), y: round(CENTER_Y + radius * Math.sin(angle)) };
}

/** Where a 0-100 score sits on its axis. Out-of-range scores are clamped onto the chart. */
export function radarPoint(index: number, axisCount: number, score: number): RadarPoint {
  const clamped = Math.max(0, Math.min(100, score));
  return pointAt(angleOf(index, axisCount), (clamped / 100) * RADAR_RADIUS);
}

export function toPolygonPoints(points: readonly RadarPoint[]): string {
  return points.map(({ x, y }) => `${x},${y}`).join(" ");
}

/** Polygon ring at a given share (0-1) of the full radius. */
export function radarRing(axisCount: number, share: number): string {
  return toPolygonPoints(Array.from({ length: axisCount }, (_, index) => radarPoint(index, axisCount, share * 100)));
}

/**
 * Slice of the chart behind a run of consecutive axes. It starts and ends
 * halfway to the neighbouring axes, on the edge of the outer ring.
 */
export function radarSector(firstIndex: number, lastIndex: number, axisCount: number): string {
  const halfStep = Math.PI / axisCount;
  const edgeRadius = RADAR_RADIUS * Math.cos(halfStep);
  return toPolygonPoints([
    { x: CENTER_X, y: CENTER_Y },
    pointAt(angleOf(firstIndex, axisCount) - halfStep, edgeRadius),
    ...Array.from({ length: lastIndex - firstIndex + 1 }, (_, offset) =>
      radarPoint(firstIndex + offset, axisCount, 100),
    ),
    pointAt(angleOf(lastIndex, axisCount) + halfStep, edgeRadius),
  ]);
}

export interface RadarLabelPlacement {
  /** Anchor position as a percentage of the chart box. */
  left: number;
  top: number;
  /** Which edge of the label touches the anchor. */
  horizontal: "start" | "center" | "end";
  vertical: "top" | "middle" | "bottom";
  /** Room between the anchor and the edge of the chart box, as a percentage of its width. */
  maxWidth: number;
}

/** Places an axis label just outside the outer ring, growing away from the chart. */
export function radarLabelPlacement(index: number, axisCount: number): RadarLabelPlacement {
  const angle = angleOf(index, axisCount);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const anchor = pointAt(angle, RADAR_RADIUS + RADAR_LABEL_GAP);
  const horizontal = Math.abs(cos) < 0.2 ? "center" : cos > 0 ? "start" : "end";
  const room =
    horizontal === "center" ? RADAR_WIDTH * 0.5 : horizontal === "start" ? RADAR_WIDTH - anchor.x : anchor.x;
  return {
    left: round((anchor.x / RADAR_WIDTH) * 100),
    top: round((anchor.y / RADAR_HEIGHT) * 100),
    horizontal,
    vertical: sin < -0.55 ? "bottom" : sin > 0.55 ? "top" : "middle",
    maxWidth: round((room / RADAR_WIDTH) * 100),
  };
}
