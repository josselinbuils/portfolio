/** In degrees, from bottom to top: narrow screens still show most of the dashboard. */
export function getCabinFieldOfView(aspect: number): number {
  return (360 / Math.PI) * Math.atan(Math.max(0.56, 0.62 / aspect));
}
