const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * One spelling per person: e-mails lower-cased, Senegalese numbers as +221 and 9 digits
 * (typed with or without spaces, dots, dashes, 00221 or +221). Other international numbers
 * keep their + form. Returns null when the input is neither.
 */
export function normalizeLogin(raw: string): string | null {
  const value = raw.trim();
  if (value.includes('@')) {
    const email = value.toLowerCase();
    return EMAIL.test(email) ? email : null;
  }
  const digits = value.replace(/[\s.\-()]/g, '');
  const local = digits.match(/^(?:\+221|00221)?(\d{9})$/);
  if (local) return `+221${local[1]}`;
  if (/^\+\d{8,15}$/.test(digits)) return digits;
  return null;
}
