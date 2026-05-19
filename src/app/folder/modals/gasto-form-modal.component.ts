import { Component, inject, Input, OnInit } from '@angular/core';
import { ModalController, ToastController } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';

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
  @Input() total: number = 0;
  @Input() isEdit: boolean = false;

  ngOnInit(): void {
    // Los datos vienen via @Input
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
    });
  }

  public cancel(): void {
    this.modalController.dismiss();
  }
}
