// Categorical person colors, in fixed order (validated light-mode palette).
// The person keeps their color whatever period is selected.
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const OTHER = '#9aa39e';

export const personColor = (index) => (index != null && index >= 0 && index < SERIES.length ? SERIES[index] : OTHER);

export function cssVar(name) {
  return getComputedStyle(document.body).getPropertyValue(name).trim();
}
