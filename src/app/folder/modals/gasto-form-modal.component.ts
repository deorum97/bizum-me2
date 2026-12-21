import { CommonModule } from '@angular/common';
import { Component, DestroyRef, inject, Input, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import {
  AlertController,
  IonicModule,
  ModalController,
  ToastController,
} from '@ionic/angular';

import { Amigo, AmigosService } from '../../core/amigos/amigos.service';
import { PhotoService } from '../../core/photos/photo.service';
import { formatMoney } from '../../core/share/recordatorio.service';

interface Seleccion {
  nombre: string;
  cantidad: string;
}

/** Acepta "86,40", "86.40" o "86,40 €". Devuelve NaN si no es válido. */
export const parseImporte = (value: unknown): number => {
  const text = String(value ?? '')
    .replace(/[€\s]/g, '')
    .replace(/\.(?=\d{3}(\D|$))/g, '')
    .replace(',', '.');
  if (!text) return NaN;
  const num = Number(text);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : NaN;
};

@Component({
  selector: 'app-gasto-form-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './gasto-form-modal.component.html',
  styleUrls: ['./gasto-form-modal.component.scss'],
})
export class GastoFormModalComponent implements OnInit {
  private modalController = inject(ModalController);
  private toastController = inject(ToastController);
  private alertController = inject(AlertController);
  private photoService = inject(PhotoService);
  private amigosService = inject(AmigosService);
  private destroyRef = inject(DestroyRef);

  @Input() nombre = '';
  @Input() total = '';

  public amigos: Amigo[] = [];
  public seleccion: Seleccion[] = [];
  public dividirIgual = true;
  public incluirme = true;
  public photoDataUrls: string[] = [];
  public error = '';

  ngOnInit(): void {
    this.amigosService.amigos$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((amigos) => (this.amigos = amigos));
  }

  // ---- Reparto ---------------------------------------------------------

  public isSelected(nombre: string): boolean {
    return this.seleccion.some((s) => s.nombre === nombre);
  }

  public toggleAmigo(nombre: string): void {
    if (this.isSelected(nombre)) {
      this.seleccion = this.seleccion.filter((s) => s.nombre !== nombre);
    } else {
      this.seleccion = [...this.seleccion, { nombre, cantidad: '' }];
    }
  }

  public get totalNum(): number {
    return parseImporte(this.total);
  }

  public get cuota(): number {
    const n = this.seleccion.length + (this.incluirme ? 1 : 0);
    const total = this.totalNum;
    if (!n || !Number.isFinite(total)) return 0;
    return Math.round((total / n) * 100) / 100;
  }

  public get resumenReparto(): string {
    if (this.seleccion.length === 0) return 'Elige con quién lo compartes';
    if (!Number.isFinite(this.totalNum)) return 'Escribe el importe';
    return `${formatMoney(this.cuota)} cada uno`;
  }

  public money(value: number): string {
    return formatMoney(value);
  }

  public async nuevoAmigo(): Promise<void> {
    const alert = await this.alertController.create({
      header: 'Nuevo amigo',
      inputs: [{ name: 'nombre', type: 'text', placeholder: 'Nombre' }],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Añadir',
          handler: async (data) => {
            const nombre = String(data?.nombre ?? '').trim();
            if (!nombre) return false;
            try {
              await this.amigosService.createAmigo(nombre);
            } catch {
              // Ya existía: se selecciona igualmente.
            }
            if (!this.isSelected(nombre)) this.toggleAmigo(nombre);
            return true;
          },
        },
      ],
    });
    await alert.present();
  }

  // ---- Fotos -----------------------------------------------------------

  public addPhotoFromCamera(): Promise<void> {
    return this.addPhoto('camera');
  }

  public addPhotoFromGallery(): Promise<void> {
    return this.addPhoto('gallery');
  }

  public removePhoto(index: number): void {
    this.photoDataUrls = this.photoDataUrls.filter((_, i) => i !== index);
  }

  private async addPhoto(source: 'camera' | 'gallery'): Promise<void> {
    try {
      const dataUrl = await this.photoService.pick(source);
      if (dataUrl) this.photoDataUrls = [...this.photoDataUrls, dataUrl];
    } catch (err: any) {
      if (String(err?.message || '').toLowerCase().includes('cancel')) return;
      await this.toast(
        source === 'camera'
          ? 'No se pudo abrir la cámara'
          : 'No se pudo abrir la galería',
      );
    }
  }

  // ---- Guardar ---------------------------------------------------------

  public async save(): Promise<void> {
    const nombre = String(this.nombre ?? '').trim();
    const total = this.totalNum;
    this.error = '';

    if (!Number.isFinite(total) || total <= 0) {
      this.error = 'Escribe un importe mayor que 0';
      return;
    }
    if (!nombre) {
      this.error = 'Ponle un nombre al gasto';
      return;
    }

    let participantes: { nombre: string; cantidad: number }[];
    if (this.dividirIgual) {
      participantes = this.seleccion.map((s) => ({
        nombre: s.nombre,
        cantidad: this.cuota,
      }));
    } else {
      participantes = this.seleccion.map((s) => ({
        nombre: s.nombre,
        cantidad: parseImporte(s.cantidad),
      }));
      if (participantes.some((p) => !Number.isFinite(p.cantidad) || p.cantidad <= 0)) {
        this.error = 'Pon cuánto debe cada persona';
        return;
      }
      const suma = participantes.reduce((s, p) => s + p.cantidad, 0);
      if (suma > total + 0.001) {
        this.error = `Lo que deben (${formatMoney(suma)}) supera el total`;
        return;
      }
    }

    await this.modalController.dismiss({
      nombre,
      total,
      newPhotoDataUrls: this.photoDataUrls,
      participantes,
    });
  }

  public cancel(): void {
    this.modalController.dismiss();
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
