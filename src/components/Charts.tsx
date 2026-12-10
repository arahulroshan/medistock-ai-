import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartOptions,
} from 'chart.js';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import type { DashboardSummary, StockoutForecast } from '../types.ts';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler
);

const BASE_GRID_COLOR = 'rgba(0, 217, 166, 0.1)';
const TICK_COLOR = '#91ADA0';
const TOOLTIP_STYLE = {
  backgroundColor: 'rgba(5, 13, 11, 0.96)',
  titleColor: '#00FF9C',
  bodyColor: '#F2FFF8',
  borderColor: 'rgba(0, 255, 156, 0.45)',
  borderWidth: 1,
  padding: 10,
};

export function DemandTrendChart({
  data,
}: {
  data: DashboardSummary['demand_trend'];
}) {
  const labels = data.map((d) => d.month);
  const actualSeries = data.map((d) => (d.month.includes('(ML)') ? null : d.total_consumed));
  const forecastSeries = data.map((d) => d.forecasted);

  const chartData = {
    labels,
    datasets: [
      {
        label: 'Historical Units Consumed',
        data: actualSeries,
        borderColor: '#00FF9C',
        backgroundColor: 'rgba(0, 255, 156, 0.14)',
        borderWidth: 2.5,
        pointRadius: 3.5,
        pointBackgroundColor: '#00FF9C',
        pointBorderColor: '#050D0B',
        pointHoverRadius: 6,
        fill: true,
        tension: 0.35,
      },
      {
        label: 'ML Projected Demand',
        data: forecastSeries,
        borderColor: '#FFD700',
        backgroundColor: 'rgba(255, 215, 0, 0.08)',
        borderWidth: 2.5,
        borderDash: [6, 4],
        pointRadius: 4,
        pointBackgroundColor: '#FFD700',
        pointBorderColor: '#050D0B',
        fill: true,
        tension: 0.35,
      },
    ],
  };

  const options: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        position: 'top',
        align: 'end',
        labels: { color: '#F2FFF8', boxWidth: 12, usePointStyle: true },
      },
      tooltip: TOOLTIP_STYLE,
    },
    scales: {
      x: { grid: { color: BASE_GRID_COLOR }, ticks: { color: TICK_COLOR, font: { size: 11 } } },
      y: { grid: { color: BASE_GRID_COLOR }, ticks: { color: TICK_COLOR, font: { size: 11 } } },
    },
  };

  return <Line data={chartData} options={options} />;
}

export function StockoutDistributionChart({
  data,
}: {
  data: DashboardSummary['stockout_distribution'];
}) {
  const chartData = {
    labels: data.map((d) => d.category),
    datasets: [
      {
        label: 'Critical',
        data: data.map((d) => d.critical),
        backgroundColor: '#FF4D6D',
        borderRadius: 4,
      },
      {
        label: 'Warning',
        data: data.map((d) => d.warning),
        backgroundColor: '#FFD700',
        borderRadius: 4,
      },
      {
        label: 'Normal',
        data: data.map((d) => d.normal),
        backgroundColor: '#00D9A6',
        borderRadius: 4,
      },
      {
        label: 'Surplus',
        data: data.map((d) => d.surplus),
        backgroundColor: '#00FF9C',
        borderRadius: 4,
      },
    ],
  };

  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        align: 'end',
        labels: { color: '#F2FFF8', boxWidth: 10 },
      },
      tooltip: TOOLTIP_STYLE,
    },
    scales: {
      x: {
        stacked: true,
        grid: { display: false },
        ticks: { color: TICK_COLOR, font: { size: 10 } },
      },
      y: {
        stacked: true,
        grid: { color: BASE_GRID_COLOR },
        ticks: { color: TICK_COLOR, stepSize: 1 },
      },
    },
  };

  return <Bar data={chartData} options={options} />;
}

export function ExpiryMonitoringChart({
  buckets,
}: {
  buckets: DashboardSummary['expiry_buckets'];
}) {
  const chartData = {
    labels: ['Expired', 'Within 30d', 'Within 60d', 'Within 90d', 'Safe (>90d)'],
    datasets: [
      {
        data: [
          buckets.expired,
          buckets.within_30,
          buckets.within_60,
          buckets.within_90,
          buckets.safe,
        ],
        backgroundColor: ['#FF4D6D', '#FF7A59', '#FFD700', '#00D9A6', '#00FF9C'],
        borderColor: '#091712',
        borderWidth: 2,
        hoverOffset: 6,
      },
    ],
  };

  const options: ChartOptions<'doughnut'> = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '66%',
    plugins: {
      legend: {
        position: 'right',
        labels: { color: '#F2FFF8', boxWidth: 12, padding: 12 },
      },
      tooltip: TOOLTIP_STYLE,
    },
  };

  return <Doughnut data={chartData} options={options} />;
}

export function FacilityComparisonChart({
  data,
}: {
  data: DashboardSummary['facility_comparison'];
}) {
  const chartData = {
    labels: data.map((d) =>
      d.facility_name.replace(' Medical Center', '').replace(' & Surgical Institute', '').replace(' Community Hospital', '').replace(' Oncology & Cardiac Center', '').replace(' Regional Clinic', '')
    ),
    datasets: [
      {
        label: 'Total Inventory Units',
        data: data.map((d) => d.total_units),
        backgroundColor: 'rgba(0, 217, 166, 0.78)',
        borderColor: '#00D9A6',
        borderWidth: 1,
        borderRadius: 6,
      },
      {
        label: 'Available Surplus Units',
        data: data.map((d) => d.surplus_units),
        backgroundColor: 'rgba(0, 255, 156, 0.85)',
        borderColor: '#00FF9C',
        borderWidth: 1,
        borderRadius: 6,
      },
    ],
  };

  const options: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top',
        align: 'end',
        labels: { color: '#F2FFF8', boxWidth: 12 },
      },
      tooltip: TOOLTIP_STYLE,
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: TICK_COLOR, font: { size: 11 } } },
      y: { grid: { color: BASE_GRID_COLOR }, ticks: { color: TICK_COLOR } },
    },
  };

  return <Bar data={chartData} options={options} />;
}

export function ForecastTrajectoryChart({ forecast }: { forecast: StockoutForecast }) {
  const labels = forecast.forecast_next_30_days.map((p) => p.day);
  const chartData = {
    labels,
    datasets: [
      {
        label: 'Upper Confidence Band',
        data: forecast.forecast_next_30_days.map((p) => p.upper),
        borderColor: 'rgba(255, 215, 0, 0.35)',
        borderDash: [4, 4],
        borderWidth: 1.5,
        pointRadius: 0,
        fill: false,
        tension: 0.3,
      },
      {
        label: 'ML Forecasted Daily Demand',
        data: forecast.forecast_next_30_days.map((p) => p.predicted),
        borderColor: '#00FF9C',
        backgroundColor: 'rgba(0, 255, 156, 0.14)',
        borderWidth: 2.5,
        pointRadius: 3,
        pointBackgroundColor: '#00FF9C',
        fill: true,
        tension: 0.3,
      },
      {
        label: 'Lower Confidence Band',
        data: forecast.forecast_next_30_days.map((p) => p.lower),
        borderColor: 'rgba(0, 217, 166, 0.35)',
        borderDash: [4, 4],
        borderWidth: 1.5,
        pointRadius: 0,
        fill: false,
        tension: 0.3,
      },
    ],
  };

  const options: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        position: 'top',
        align: 'end',
        labels: { color: '#F2FFF8', boxWidth: 10 },
      },
      tooltip: TOOLTIP_STYLE,
    },
    scales: {
      x: { grid: { color: BASE_GRID_COLOR }, ticks: { color: TICK_COLOR } },
      y: { grid: { color: BASE_GRID_COLOR }, ticks: { color: TICK_COLOR } },
    },
  };

  return <Line data={chartData} options={options} />;
}
