import { closestOnSegment, distToSegment, type Vec } from './math';

/** A polyline path that enemies follow by travelled distance. */
export class Path {
  readonly points: Vec[];
  readonly cumulative: number[];
  readonly length: number;

  constructor(points: Vec[]) {
    if (points.length < 2) throw new Error('A path needs at least two points');
    this.points = points.map((p) => ({ x: p.x, y: p.y }));
    this.cumulative = [0];
    let total = 0;
    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i - 1];
      const b = this.points[i];
      total += Math.hypot(b.x - a.x, b.y - a.y);
      this.cumulative.push(total);
    }
    this.length = total;
  }

  private segmentIndex(d: number): number {
    // binary search for the segment containing distance d
    let lo = 0;
    let hi = this.cumulative.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (this.cumulative[mid] <= d) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  /** World position after travelling distance d along the path (clamped to the ends). */
  positionAt(d: number, out: Vec = { x: 0, y: 0 }): Vec {
    if (d <= 0) {
      out.x = this.points[0].x;
      out.y = this.points[0].y;
      return out;
    }
    if (d >= this.length) {
      const last = this.points[this.points.length - 1];
      out.x = last.x;
      out.y = last.y;
      return out;
    }
    const i = this.segmentIndex(d);
    const a = this.points[i];
    const b = this.points[i + 1];
    const segLen = this.cumulative[i + 1] - this.cumulative[i];
    const t = segLen === 0 ? 0 : (d - this.cumulative[i]) / segLen;
    out.x = a.x + (b.x - a.x) * t;
    out.y = a.y + (b.y - a.y) * t;
    return out;
  }

  /** Unit direction of travel at distance d. */
  directionAt(d: number): Vec {
    const i = Math.min(this.segmentIndex(Math.max(0, Math.min(d, this.length - 0.001))), this.points.length - 2);
    const a = this.points[i];
    const b = this.points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  }

  /** Minimum distance from a point to the path polyline. */
  distanceTo(p: Vec): number {
    let best = Infinity;
    for (let i = 0; i < this.points.length - 1; i++) {
      const d = distToSegment(p, this.points[i], this.points[i + 1]);
      if (d < best) best = d;
    }
    return best;
  }

  /** Closest point on the path and the distance-along-path of that point. */
  closestPoint(p: Vec): { x: number; y: number; distance: number; along: number } {
    let best = { x: 0, y: 0, distance: Infinity, along: 0 };
    for (let i = 0; i < this.points.length - 1; i++) {
      const a = this.points[i];
      const b = this.points[i + 1];
      const c = closestOnSegment(p, a, b);
      const d = Math.hypot(p.x - c.x, p.y - c.y);
      if (d < best.distance) {
        const segLen = this.cumulative[i + 1] - this.cumulative[i];
        best = { x: c.x, y: c.y, distance: d, along: this.cumulative[i] + segLen * c.t };
      }
    }
    return best;
  }
}
