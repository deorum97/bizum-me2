import { Component, OnInit, ViewChild, inject } from '@angular/core';
import { Router } from '@angular/router';
import { map } from 'rxjs';
import { IonMenu, NavController, Platform } from '@ionic/angular';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

import { AuthService } from './core/auth/auth.service';

/** Pantallas desde las que "atrás" minimiza la app en vez de navegar. */
const ROOT_URLS = ['/folder/gastos', '/login'];

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['app.component.scss'],
  standalone: false,
})
export class AppComponent implements OnInit {
  @ViewChild(IonMenu) menu?: IonMenu;
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly platform = inject(Platform);
  private readonly nav = inject(NavController);
  public readonly user$ = this.authService.user$;
  public readonly userEmail$ = this.user$.pipe(
    map((user) => user?.email || 'Cuenta autenticada'),
  );
  public readonly userName$ = this.user$.pipe(
    map((user) => user?.displayName || 'Usuario'),
  );

  ngOnInit(): void {
    if (!Capacitor.isNativePlatform()) return;

    // Iconos oscuros sobre la cabecera blanca.
    void StatusBar.setStyle({ style: Style.Light }).catch(() => undefined);

    // Botón atrás de Android. Menús y modales se cierran antes (Ionic les da
    // más prioridad). Este manejador sustituye al de Ionic, que cierra la app:
    // vuelve atrás si se puede; en pantallas raíz minimiza la app.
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

  public closeMenu(): void {
    this.menu?.close();
  }

  public async logout(): Promise<void> {
    await this.closeMenu();
    await this.authService.logout();
    await this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
