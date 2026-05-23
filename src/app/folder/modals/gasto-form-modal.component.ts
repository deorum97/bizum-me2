import { Component, inject, Input, OnInit } from '@angular/core';
import { ModalController, ToastController } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';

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
      const toast = await this.toastController.create({
        message: 'Pon un nombre válido y una cantidad',
        duration: 2000,
        cssClass: 'white-toast',
      });
      await toast.present();
      return;
    } else {
      const toast = await this.toastController.create({
        message: this.isEdit ? 'Gasto actualizado' : 'Gasto creado',
        duration: 2000,
        cssClass: 'white-toast',
      });
      await toast.present();
    }

    await this.modalController.dismiss({
      nombre: nombreTrimmed,
      total: totalNum,
      newPhotoDataUrls: this.photoDataUrls,
    });
  }

  public cancel(): void {
    this.modalController.dismiss();
  }

  public async addPhotoFromCamera(): Promise<void> {
    try {
      const photo = await Camera.getPhoto({
        quality: 75,
        allowEditing: false,
        source: CameraSource.Camera,
        resultType: CameraResultType.DataUrl,
      });

      if (!photo.dataUrl) return;
      const compressed = await this.compressDataUrl(photo.dataUrl);
      this.photoDataUrls = [...this.photoDataUrls, compressed];
    } catch (_) {
      const toast = await this.toastController.create({
        message: 'No se pudo abrir la camara',
        duration: 1800,
        cssClass: 'white-toast',
      });
      await toast.present();
    }
  }

  public async addPhotoFromGallery(): Promise<void> {
    try {
      const photo = await Camera.getPhoto({
        quality: 75,
        allowEditing: false,
        source: CameraSource.Photos,
        resultType: CameraResultType.DataUrl,
      });

      if (!photo.dataUrl) return;
      const compressed = await this.compressDataUrl(photo.dataUrl);
      this.photoDataUrls = [...this.photoDataUrls, compressed];
    } catch (_) {
      const toast = await this.toastController.create({
        message: 'No se pudo abrir la galeria',
        duration: 1800,
        cssClass: 'white-toast',
      });
      await toast.present();
    }
  }

  public removePhoto(index: number): void {
    this.photoDataUrls = this.photoDataUrls.filter((_, i) => i !== index);
  }

  // removed: helper to convert File -> data URL (file input removed)

  private async compressDataUrl(dataUrl: string): Promise<string> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 1400;
        const ratio = Math.min(maxSide / img.width, maxSide / img.height, 1);
        const width = Math.round(img.width * ratio);
        const height = Math.round(img.height * ratio);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }
}
