/** Monotone cubic interpolation (Fritsch-Carlson): smooth through every point without overshoot. */
export function smoothLinePath(points: readonly { x: number; y: number }[]): string {
  const n = points.length;
  if (n === 0) return "";
  if (n === 1) return `M${points[0]!.x.toFixed(2)} ${points[0]!.y.toFixed(2)}`;
  if (n === 2) return `M${points[0]!.x.toFixed(2)} ${points[0]!.y.toFixed(2)} L${points[1]!.x.toFixed(2)} ${points[1]!.y.toFixed(2)}`;

  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const step = points[i + 1]!.x - points[i]!.x || 1;
    dx.push(step);
    slope.push((points[i + 1]!.y - points[i]!.y) / step);
  }

  const tangent: number[] = new Array(n);
  tangent[0] = slope[0]!;
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1]! * slope[i]! <= 0) tangent[i] = 0;
    else {
      const w1 = 2 * dx[i]! + dx[i - 1]!;
      const w2 = dx[i]! + 2 * dx[i - 1]!;
      tangent[i] = (w1 + w2) / (w1 / slope[i - 1]! + w2 / slope[i]!);
    }
  }
  tangent[n - 1] = slope[n - 2]!;

  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      tangent[i] = 0;
      tangent[i + 1] = 0;
      continue;
    }
    const a = tangent[i]! / slope[i]!;
    const b = tangent[i + 1]! / slope[i]!;
    const magnitude = a * a + b * b;
    if (magnitude > 9) {
      const scale = 3 / Math.sqrt(magnitude);
      tangent[i] = scale * a * slope[i]!;
      tangent[i + 1] = scale * b * slope[i]!;
    }
  }

  let path = `M${points[0]!.x.toFixed(2)} ${points[0]!.y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const third = dx[i]! / 3;
    const c1x = points[i]!.x + third;
    const c1y = points[i]!.y + tangent[i]! * third;
    const c2x = points[i + 1]!.x - third;
    const c2y = points[i + 1]!.y - tangent[i + 1]! * third;
    path += ` C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${points[i + 1]!.x.toFixed(2)} ${points[i + 1]!.y.toFixed(2)}`;
  }
  return path;
}
