import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { BehaviorSubject } from 'rxjs';

export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'bm-theme';

/**
 * Aplica el tema claro u oscuro.
 * - "system" sigue el ajuste del móvil (y cambia solo si el usuario lo cambia).
 * - La preferencia se guarda en el dispositivo.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly media = window.matchMedia('(prefers-color-scheme: dark)');
  private readonly preferenceSubject = new BehaviorSubject<ThemePreference>(
    this.readPreference(),
  );
  public readonly preference$ = this.preferenceSubject.asObservable();

  constructor() {
    this.media.addEventListener('change', () => this.apply());
    this.apply();
  }

  public get preference(): ThemePreference {
    return this.preferenceSubject.value;
  }

  public setPreference(preference: ThemePreference): void {
    try {
      localStorage.setItem(STORAGE_KEY, preference);
    } catch {
      // Sin almacenamiento: se aplica solo en esta sesión.
    }
    this.preferenceSubject.next(preference);
    this.apply();
  }

  public isDark(): boolean {
    const pref = this.preferenceSubject.value;
    return pref === 'dark' || (pref === 'system' && this.media.matches);
  }

  private apply(): void {
    const dark = this.isDark();
    document.documentElement.classList.toggle('ion-palette-dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';

    if (Capacitor.isNativePlatform()) {
      // Style.Dark = iconos claros (para fondo oscuro) y al revés.
      void StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(
        () => undefined,
      );
    }
  }

  private readPreference(): ThemePreference {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      if (value === 'light' || value === 'dark' || value === 'system') {
        return value;
      }
    } catch {
      // Sin almacenamiento.
    }
    return 'system';
  }
}
