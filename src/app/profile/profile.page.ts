import { CommonModule } from '@angular/common';
import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  AlertController,
  IonicModule,
  ToastController,
} from '@ionic/angular';
import { Subscription } from 'rxjs';

import { AuthService } from '../core/auth/auth.service';
import { ThemePreference, ThemeService } from '../core/theme/theme.service';

interface ThemeOption {
  value: ThemePreference;
  label: string;
  icon: string;
}

@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  styleUrls: ['./profile.page.scss'],
  standalone: true,
  imports: [IonicModule, CommonModule, FormsModule],
})
export class ProfilePage implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private themeService = inject(ThemeService);
  private toastController = inject(ToastController);
  private alertController = inject(AlertController);
  private router = inject(Router);

  public displayName = '';
  public email = '';
  public initials = '';
  public newPassword = '';
  public confirmPassword = '';
  public canChangePassword = false;
  public showPassword = false;
  public theme: ThemePreference = this.themeService.preference;

  public readonly themeOptions: ThemeOption[] = [
    { value: 'system', label: 'Automático', icon: 'phone-portrait-outline' },
    { value: 'light', label: 'Claro', icon: 'sunny-outline' },
    { value: 'dark', label: 'Oscuro', icon: 'moon-outline' },
  ];

  private subs: Subscription[] = [];

  ngOnInit(): void {
    this.subs.push(
      this.authService.user$.subscribe((user) => {
        this.displayName = user?.displayName || '';
        this.email = user?.email || '';
        this.initials = (this.displayName || this.email)
          .split(/[\s@.]+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0].toUpperCase())
          .join('');
        this.canChangePassword = (user?.providerData || []).some(
          (p: any) => p.providerId === 'password',
        );
      }),
      this.themeService.preference$.subscribe((t) => (this.theme = t)),
    );
  }

  ngOnDestroy(): void {
    this.subs.forEach((s) => s.unsubscribe());
  }

  public setTheme(value: ThemePreference): void {
    this.themeService.setPreference(value);
  }

  public async saveName(): Promise<void> {
    try {
      await this.authService.updateDisplayName(this.displayName.trim());
      await this.toast('Nombre actualizado');
    } catch (e: any) {
      await this.toast(e?.message || 'No se pudo guardar el nombre');
    }
  }

  public async changePassword(): Promise<void> {
    if (this.newPassword.length < 6) {
      await this.toast('La contraseña necesita al menos 6 caracteres');
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      await this.toast('Las contraseñas no coinciden');
      return;
    }
    try {
      await this.authService.updatePassword(this.newPassword);
      this.newPassword = '';
      this.confirmPassword = '';
      this.showPassword = false;
      await this.toast('Contraseña cambiada');
    } catch (e: any) {
      await this.toast(e?.message || 'No se pudo cambiar la contraseña');
    }
  }

  public async logout(): Promise<void> {
    const confirm = await this.alertController.create({
      header: 'Cerrar sesión',
      message: '¿Seguro que quieres salir?',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Cerrar sesión',
          role: 'destructive',
          handler: async () => {
            await this.authService.logout();
            await this.router.navigateByUrl('/login', { replaceUrl: true });
          },
        },
      ],
    });
    await confirm.present();
  }

  private async toast(message: string): Promise<void> {
    const toast = await this.toastController.create({
      message,
      duration: 2000,
      cssClass: 'white-toast',
      position: 'top',
    });
    await toast.present();
  }
}
