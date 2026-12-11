import type { RegisteredUser, StaffAccount } from '../types/archive';

export interface BirthdayContact {
  id: string;
  kind: 'Usuario' | 'Personal Institucional';
  fullName: string;
  firstName: string;
  email: string;
  birthDate: string; // YYYY-MM-DD
  subtitle: string;
  daysUntil: number;
  isToday: boolean;
  emailAllowed: boolean;
}

const MONTH_NAMES_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

export function parseBirthDateParts(
  iso?: string
): { year: number; month: number; day: number } | null {
  if (!iso || typeof iso !== 'string') return null;
  const match = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function formatBirthDateShort(iso?: string): string {
  const parts = parseBirthDateParts(iso);
  if (!parts) return 'Sin fecha';
  return `${String(parts.day).padStart(2, '0')}/${String(parts.month).padStart(2, '0')}/${parts.year}`;
}

export function formatBirthdayDayMonth(iso?: string): string {
  const parts = parseBirthDateParts(iso);
  if (!parts) return '';
  return `${parts.day} de ${MONTH_NAMES_ES[parts.month - 1]}`;
}

export function getLocalTodayYmd(now: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  ymd: string;
} {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  return {
    year,
    month,
    day,
    ymd: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

export function computeDaysUntilBirthday(
  birthDate?: string,
  now: Date = new Date()
): number | null {
  const parts = parseBirthDateParts(birthDate);
  if (!parts) return null;
  const { year, month, day } = getLocalTodayYmd(now);
  if (parts.month === month && parts.day === day) return 0;

  const todayUtc = Date.UTC(year, month - 1, day);
  let targetYear = year;
  let nextUtc = Date.UTC(targetYear, parts.month - 1, parts.day);
  if (nextUtc < todayUtc) {
    targetYear += 1;
    nextUtc = Date.UTC(targetYear, parts.month - 1, parts.day);
  }
  return Math.round((nextUtc - todayUtc) / 86_400_000);
}

export function isBirthdayToday(birthDate?: string, now: Date = new Date()): boolean {
  return computeDaysUntilBirthday(birthDate, now) === 0;
}

export function collectBirthdayContacts(
  registeredUsers: RegisteredUser[],
  staffAccounts: StaffAccount[],
  now: Date = new Date()
): BirthdayContact[] {
  const contacts: BirthdayContact[] = [];
  const seenEmails = new Set<string>();

  for (const staff of staffAccounts) {
    if (staff.status !== 'Activo' || !staff.email) continue;
    const daysUntil = computeDaysUntilBirthday(staff.birthDate, now);
    if (daysUntil === null || !staff.birthDate) continue;
    const emailKey = staff.email.trim().toLowerCase();
    seenEmails.add(emailKey);
    const firstName = staff.fullName.trim().split(/\s+/)[0] || staff.fullName;
    contacts.push({
      id: staff.id,
      kind: 'Personal Institucional',
      fullName: staff.fullName,
      firstName,
      email: staff.email,
      birthDate: staff.birthDate,
      subtitle: `${staff.department}${staff.institution ? ` · ${staff.institution}` : ''}`,
      daysUntil,
      isToday: daysUntil === 0,
      emailAllowed: true,
    });
  }

  for (const user of registeredUsers) {
    if (!user.email) continue;
    const daysUntil = computeDaysUntilBirthday(user.birthDate, now);
    if (daysUntil === null || !user.birthDate) continue;
    const emailKey = user.email.trim().toLowerCase();
    if (seenEmails.has(emailKey)) continue;
    seenEmails.add(emailKey);
    const fullName = `${user.firstName} ${user.lastName}`.trim();
    contacts.push({
      id: user.id,
      kind: 'Usuario',
      fullName,
      firstName: user.firstName || fullName,
      email: user.email,
      birthDate: user.birthDate,
      subtitle: `${user.profile}${user.institution ? ` · ${user.institution}` : ''}`,
      daysUntil,
      isToday: daysUntil === 0,
      emailAllowed: user.emailConsent !== false,
    });
  }

  return contacts.sort(
    (a, b) => a.daysUntil - b.daysUntil || a.fullName.localeCompare(b.fullName, 'es')
  );
}
