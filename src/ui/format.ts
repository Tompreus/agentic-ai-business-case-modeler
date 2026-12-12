const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const eur = (v: number | null | undefined) => (v === null || v === undefined || !isFinite(v) ? 'n/a' : `${nf0.format(Math.round(v))}`);
export const eurC = (v: number | null | undefined) => {
  if (v === null || v === undefined || !isFinite(v)) return 'n/a';
  const a = Math.abs(v);
  if (a >= 1e6) return `${nf2.format(v / 1e6)} m`;
  if (a >= 1e3) return `${nf0.format(v / 1e3)} k`;
  return nf0.format(v);
};
export const pct = (v: number | null | undefined, d = 1) => (v === null || v === undefined || !isFinite(v) ? 'n/a' : `${(v * 100).toFixed(d)} %`);
export const num = (v: number | null | undefined, d = 1) =>
  v === null || v === undefined || !isFinite(v) ? 'n/a' : new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
export const months = (v: number | null | undefined) => (v === null || v === undefined ? 'n/a' : v >= 999 ? '> horizon' : `${v} months`);
export const eur4 = (v: number) => v.toFixed(4);

export const COLORS = {
  decentral: '#FF6D00',
  central: '#2E2E38',
  hybrid: '#188CE5',
  yellow: '#FFE600',
  ink: '#2E2E38',
  muted: '#747480',
  grid: '#E1E1E6',
  pos: '#168736',
  neg: '#B9251C',
  neutral: '#A3A3AB',
} as const;
