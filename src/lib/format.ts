export type AppLanguage = 'es' | 'en';

const localeFor = (language: AppLanguage) => (language === 'es' ? 'es-CL' : 'en-US');

/** "5 dic" / "Dec 5" según el idioma activo (antes estaba fijo a es-CL). */
export const formatShortDate = (date: Date | string | number, language: AppLanguage): string =>
  new Date(date).toLocaleDateString(localeFor(language), { day: 'numeric', month: 'short' });

/** "YYYY-MM-DD" como fecha LOCAL (new Date(iso) la interpretaría en UTC y correría un día). */
export const parseIsoDate = (iso: string): Date => {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
};

/** "YYYY-MM-DD" → "30 nov" / "Nov 30", sin correr el día por zona horaria. */
export const formatIsoDate = (iso: string, language: AppLanguage): string =>
  formatShortDate(parseIsoDate(iso), language);

/** Hoy como "YYYY-MM-DD" en hora LOCAL (toISOString usaría UTC). */
export const todayIso = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

/** Pesos chilenos: "$48.500". Siempre es-CL, sin importar el idioma de la interfaz. */
export const formatCLP = (amount: number): string =>
  `$${Math.round(amount).toLocaleString('es-CL')}`;

/** "YYYY-MM" → "noviembre 2026" / "November 2026". */
export const formatPeriod = (period: string, language: AppLanguage): string => {
  const [year, month] = period.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString(localeFor(language), { month: 'long', year: 'numeric' });
};

/**
 * "YYYY-MM" → "Noviembre de 2026" / "November 2026": como formatPeriod, pero con SOLO la primera
 * letra en mayúscula (la clase CSS `capitalize` la ponía en cada palabra: "Noviembre De 2026").
 */
export const formatPeriodTitle = (period: string, language: AppLanguage): string => {
  const text = formatPeriod(period, language);
  return text.charAt(0).toLocaleUpperCase(localeFor(language)) + text.slice(1);
};

/** "YYYY-MM" → solo el mes: "noviembre" / "November". */
export const formatMonthName = (period: string, language: AppLanguage): string => {
  const [year, month] = period.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString(localeFor(language), { month: 'long' });
};

/** Período actual como "YYYY-MM". */
export const currentPeriod = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

/** Desplaza un período "YYYY-MM" en N meses (negativo = atrás). */
export const shiftPeriod = (period: string, delta: number): string => {
  const [year, month] = period.split('-').map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

/** Días de calendario entre hoy (00:00) y la fecha dada. Negativo si ya pasó. */
export const daysFromToday = (date: Date | string | number): number => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
};
