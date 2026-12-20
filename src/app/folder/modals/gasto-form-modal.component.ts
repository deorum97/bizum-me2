import { Component, inject, Input, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule, ModalController, ToastController } from '@ionic/angular';

import { PhotoService } from '../../core/photos/photo.service';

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
  private photoService = inject(PhotoService);

  @Input() nombre: string = '';
  @Input() total?: number;
  @Input() isEdit: boolean = false;
  @Input() initialPhotoUrls: string[] = [];

  public photoDataUrls: string[] = [];

  ngOnInit(): void {
    this.photoDataUrls = [...this.initialPhotoUrls];
  }

  public async save(): Promise<void> {
    const nombreTrimmed = String(this.nombre ?? '').trim();
    const totalNum = Number(this.total);

    if (!nombreTrimmed || !Number.isFinite(totalNum) || totalNum <= 0) {
      await this.toast('Pon un nombre válido y una cantidad');
      return;
    }

    await this.modalController.dismiss({
      nombre: nombreTrimmed,
      total: Math.round(totalNum * 100) / 100,
      newPhotoDataUrls: this.photoDataUrls,
    });
  }

  public cancel(): void {
    this.modalController.dismiss();
  }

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

  private async toast(message: string): Promise<void> {
    const toast = await this.toastController.create({
      message,
      duration: 2000,
      cssClass: 'white-toast',
    });
    await toast.present();
  }
}
