import {
  Chart, LineController, BarController, LineElement, BarElement, PointElement,
  LinearScale, CategoryScale, Tooltip, Legend, Filler,
} from 'chart.js';
import { personColor, cssVar } from './colors.js';
import { num, dateShort, monthLabel, hourLabel, WEEKDAYS } from './format.js';

Chart.register(LineController, BarController, LineElement, BarElement, PointElement, LinearScale, CategoryScale, Tooltip, Legend, Filler);

const registry = new Map();

function base() {
  const ink2 = cssVar('--ink-2') || '#555';
  const grid = cssVar('--rule') || '#e5e5e5';
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.font.size = 12;
  Chart.defaults.color = ink2;
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: cssVar('--ink') || '#111',
        titleColor: cssVar('--panel') || '#fff',
        bodyColor: cssVar('--panel') || '#fff',
        padding: 10,
        cornerRadius: 6,
        titleFont: { weight: '600' },
        displayColors: true,
        boxPadding: 4,
      },
    },
    scales: {
      x: { grid: { display: false }, border: { color: grid }, ticks: { maxRotation: 0, autoSkipPadding: 16 } },
      y: { beginAtZero: true, grid: { color: grid }, border: { display: false }, ticks: { precision: 0, callback: (v) => num(v) } },
    },
  };
}

function mount(id, config) {
  registry.get(id)?.destroy();
  const canvas = document.getElementById(id);
  if (!canvas) return null;
  const chart = new Chart(canvas, config);
  registry.set(id, chart);
  return chart;
}

export function destroyAll() {
  for (const c of registry.values()) c.destroy();
  registry.clear();
}

export function dailyChart(id, daily) {
  const brand = cssVar('--brand');
  // 7-day rolling average keeps the long history readable
  const avg = daily.map((_, i) => {
    const s = daily.slice(Math.max(0, i - 6), i + 1);
    return s.reduce((a, [, c]) => a + c, 0) / s.length;
  });
  const opts = base();
  opts.scales.x.ticks.callback = function (v) {
    return dateShort(daily[v][0]);
  };
  opts.plugins.tooltip.callbacks = {
    title: (items) => dateShort(daily[items[0].dataIndex][0]),
    label: (item) => (item.datasetIndex === 0 ? ` ${num(item.raw)} messages` : ` ${num(item.raw)} a day, 7-day average`),
  };
  return mount(id, {
    type: 'line',
    data: {
      labels: daily.map((d, i) => i),
      datasets: [
        { data: daily.map((d) => d[1]), borderColor: cssVar('--rule-strong'), borderWidth: 1, pointRadius: 0, pointHoverRadius: 4, tension: 0 },
        { data: avg, borderColor: brand, borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, pointHoverBackgroundColor: brand, tension: 0.25 },
      ],
    },
    options: opts,
  });
}

export function monthlyChart(id, monthly, people) {
  const shown = people.filter((p) => p.color >= 0).slice(0, 8);
  const shownNames = new Set(shown.map((p) => p.name));
  const datasets = shown.map((p) => ({
    label: p.name,
    data: monthly.map((m) => m.byPerson[p.name] || 0),
    backgroundColor: personColor(p.color),
    borderColor: cssVar('--panel'),
    borderWidth: { top: 2, bottom: 0, left: 0, right: 0 },
    borderSkipped: false,
    borderRadius: 0,
    stack: 's',
  }));
  const other = monthly.map((m) => Object.entries(m.byPerson).reduce((s, [n, c]) => s + (shownNames.has(n) ? 0 : c), 0));
  if (other.some((x) => x > 0)) datasets.push({ label: 'Everyone else', data: other, backgroundColor: personColor(-1), borderColor: cssVar('--panel'), borderWidth: { top: 2, bottom: 0, left: 0, right: 0 }, borderSkipped: false, stack: 's' });
  const opts = base();
  opts.scales.x.stacked = true;
  opts.scales.y.stacked = true;
  opts.plugins.legend = { display: datasets.length > 1, position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, useBorderRadius: true, borderRadius: 2 } };
  opts.plugins.tooltip.callbacks = { label: (item) => ` ${item.dataset.label}: ${num(item.raw)}` };
  opts.datasets = { bar: { categoryPercentage: 0.86, barPercentage: 1 } };
  return mount(id, { type: 'bar', data: { labels: monthly.map((m) => monthLabel(m.month)), datasets }, options: opts });
}

function simpleBars(id, labels, values, unit, highlightMax = true) {
  const brand = cssVar('--brand');
  const soft = cssVar('--brand-soft');
  const max = Math.max(...values);
  const opts = base();
  opts.plugins.tooltip.callbacks = { label: (item) => ` ${num(item.raw)} ${unit}` };
  opts.plugins.tooltip.displayColors = false;
  return mount(id, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        data: values,
        backgroundColor: values.map((v) => (highlightMax && v === max ? brand : soft)),
        borderRadius: { topLeft: 4, topRight: 4 },
        borderSkipped: 'bottom',
        categoryPercentage: 0.86,
        barPercentage: 1,
      }],
    },
    options: opts,
  });
}

export const hoursChart = (id, hours) => simpleBars(id, hours.map((_, h) => hourLabel(h)), hours, 'messages');
export const weekdayChart = (id, weekdays) => simpleBars(id, WEEKDAYS.map((d) => d.slice(0, 3)), weekdays, 'messages');
export const searchChart = (id, byMonth) => simpleBars(id, byMonth.map(([m]) => monthLabel(m)), byMonth.map(([, c]) => c), 'times', false);
