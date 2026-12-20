import { Component, DestroyRef, inject, Input, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ModalController } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { AmigosService, Amigo } from '../../core/amigos/amigos.service';

@Component({
  selector: 'app-participante-form-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './participante-form-modal.component.html',
  styleUrls: ['./participante-form-modal.component.scss'],
})
export class ParticipanteFormModalComponent implements OnInit {
  private modalController = inject(ModalController);
  private amigosService = inject(AmigosService);
  private destroyRef = inject(DestroyRef);

  @Input() nombre: string = '';
  @Input() cantidad?: number;
  @Input() isEdit: boolean = false;

  public amigos: Amigo[] = [];
  public filteredSuggestions: Amigo[] = [];
  public showSuggestions = false;

  ngOnInit(): void {
    this.amigosService.amigos$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((amigos) => {
      this.amigos = amigos;
      this.updateSuggestions();
    });
  }

  public onNombreChange(): void {
    this.updateSuggestions();
  }

  private updateSuggestions(): void {
    const query = String(this.nombre ?? '')
      .trim()
      .toLowerCase();

    if (query.length === 0) {
      this.filteredSuggestions = this.amigos;
      this.showSuggestions = false;
      return;
    }

    this.filteredSuggestions = this.amigos.filter((amigo) =>
      amigo.nombre.toLowerCase().includes(query),
    );
    this.showSuggestions = this.filteredSuggestions.length > 0;
  }

  public selectSuggestion(amigo: Amigo): void {
    this.nombre = amigo.nombre;
    this.showSuggestions = false;
  }

  public onInputBlur(): void {
    setTimeout(() => {
      this.showSuggestions = false;
    }, 150);
  }

  public async save(): Promise<void> {
    const nombreTrimmed = String(this.nombre ?? '').trim();
    const cantidadNum = Number(this.cantidad);

    if (!nombreTrimmed || !Number.isFinite(cantidadNum) || cantidadNum <= 0) {
      return;
    }

    await this.modalController.dismiss({
      nombre: nombreTrimmed,
      cantidad: Math.round(cantidadNum * 100) / 100,
    });
  }

  public cancel(): void {
    this.modalController.dismiss();
  }
}
