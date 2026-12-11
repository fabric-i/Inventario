export const COLORS = {
  bg: '#F8FAFC',
  card: '#FFFFFF',
  primary: '#1E3A8A', // Deep Navy
  primaryLight: '#DBEAFE',
  accent: '#0EA5E9',
  text: '#0F172A',
  muted: '#64748B',
  border: '#E2E8F0',
  success: '#16A34A',
  successBg: '#DCFCE7',
  warning: '#D97706',
  warningBg: '#FEF3C7',
  danger: '#DC2626',
  dangerBg: '#FEE2E2',
};

export const CATEGORIES = [
  'Todas',
  'Zapatillas',
  'Sandalias',
  'Botas',
  'Formales',
  'Deportivos',
  'Otros',
];

export const STANDARD_SIZES = ['34', '35', '36', '37', '38', '39', '40', '41', '42', '43', '44'];

export function formatPrice(price: number): string {
  return `$${Number(price).toFixed(2)}`;
}
