import { Component, inject, Input, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';

@Component({
  selector: 'app-participante-form-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './participante-form-modal.component.html',
  styleUrls: ['./participante-form-modal.component.scss'],
})
export class ParticipanteFormModalComponent implements OnInit {
  private modalController = inject(ModalController);

  @Input() nombre: string = '';
  @Input() cantidad: number = 0;
  @Input() isEdit: boolean = false;

  ngOnInit(): void {
    // Los datos vienen via @Input
  }

  public async save(): Promise<void> {
    const nombreTrimmed = String(this.nombre ?? '').trim();
    const cantidadNum = Number(this.cantidad);

    if (!nombreTrimmed || !Number.isFinite(cantidadNum) || cantidadNum <= 0) {
      return;
    }

    await this.modalController.dismiss({
      nombre: nombreTrimmed,
      cantidad: cantidadNum,
    });
  }

  public cancel(): void {
    this.modalController.dismiss();
  }
}
