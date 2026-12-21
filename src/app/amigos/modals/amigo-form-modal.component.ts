import { Component, inject, Input } from '@angular/core';
import { ModalController, ToastController } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';

@Component({
  selector: 'app-amigo-form-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './amigo-form-modal.component.html',
  styleUrls: ['./amigo-form-modal.component.scss'],
})
export class AmigoFormModalComponent {
  private modalController = inject(ModalController);
  private toastController = inject(ToastController);

  @Input() nombre: string = '';

  public async save(): Promise<void> {
    const nombreTrimmed = String(this.nombre ?? '').trim();

    if (!nombreTrimmed) {
      const toast = await this.toastController.create({
        message: 'Introduce el nombre del amigo',
        duration: 2000,
        cssClass: 'white-toast',
        position: 'top',
      });
      await toast.present();
      return;
    }

    await this.modalController.dismiss({
      nombre: nombreTrimmed,
    });
  }

  public cancel(): void {
    this.modalController.dismiss();
  }
}
