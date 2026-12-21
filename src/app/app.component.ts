import { Component, OnInit, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { NavController, Platform } from '@ionic/angular';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { filter } from 'rxjs';

import { AuthService } from './core/auth/auth.service';
import { ThemeService } from './core/theme/theme.service';

/** Pantallas desde las que "atrás" minimiza la app en vez de navegar. */
const ROOT_URLS = ['/folder/gastos', '/login'];

interface Tab {
  url: string;
  label: string;
  icon: string;
  iconActive: string;
}

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly platform = inject(Platform);
  private readonly nav = inject(NavController);
  // Se crea al arrancar para aplicar el tema antes de pintar nada.
  private readonly theme = inject(ThemeService);

  public readonly tabs: Tab[] = [
    { url: '/folder/gastos', label: 'Gastos', icon: 'receipt-outline', iconActive: 'receipt' },
    { url: '/amigos', label: 'Amigos', icon: 'people-outline', iconActive: 'people' },
    { url: '/profile', label: 'Perfil', icon: 'person-circle-outline', iconActive: 'person-circle' },
  ];

  public showTabbar = false;
  private currentUrl = '';
  private loggedIn = false;

  ngOnInit(): void {
    this.authService.user$.subscribe((user) => {
      this.loggedIn = Boolean(user);
      this.updateTabbar();
    });
    this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe((e) => {
        this.currentUrl = e.urlAfterRedirects.split('?')[0];
        this.updateTabbar();
      });

    if (!Capacitor.isNativePlatform()) return;

    // Botón atrás de Android. Hojas y alertas se cierran antes (Ionic les da
    // más prioridad). Vuelve atrás si se puede; en pantallas raíz minimiza.
    this.platform.backButton.subscribeWithPriority(1, async () => {
      if (await this.nav.pop()) return;
      const url = this.router.url.split('?')[0];
      if (ROOT_URLS.includes(url)) {
        await App.minimizeApp();
      } else {
        await this.nav.navigateRoot('/folder/gastos');
      }
    });
  }

  public isActive(url: string): boolean {
    return this.currentUrl === url;
  }

  public go(url: string): void {
    if (this.isActive(url)) return;
    void this.nav.navigateRoot(url, { animated: false });
  }

  private updateTabbar(): void {
    this.showTabbar =
      this.loggedIn && this.tabs.some((t) => t.url === this.currentUrl);
  }
}
