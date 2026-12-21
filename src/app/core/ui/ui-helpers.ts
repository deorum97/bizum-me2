import { Timestamp } from '@angular/fire/firestore';

const dayMonth = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
});

/** "12 dic" */
export const formatShortDate = (ts?: Timestamp | null): string => {
  const date = ts?.toDate?.();
  return date ? dayMonth.format(date).replace('.', '') : '';
};

/** Clase de color estable para el avatar de una persona (c0…c3). */
export const avatarClass = (nombre: string): string => {
  const key = String(nombre || '')
    .trim()
    .toLowerCase();
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return 'c' + (Math.abs(hash) % 4);
};

export const initial = (nombre: string): string =>
  String(nombre || '?')
    .trim()
    .charAt(0)
    .toUpperCase();

export const plural = (n: number, one: string, many: string): string =>
  `${n} ${n === 1 ? one : many}`;
