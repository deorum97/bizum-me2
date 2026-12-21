import { Component, DestroyRef, inject, Input, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ModalController } from '@ionic/angular';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { AmigosService, Amigo } from '../../core/amigos/amigos.service';
import { parseImporte } from './gasto-form-modal.component';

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
  @Input() cantidad?: number | string;
  public error = '';
  @Input() isEdit: boolean = false;

  public amigos: Amigo[] = [];
  public filteredSuggestions: Amigo[] = [];
  public showSuggestions = false;

  ngOnInit(): void {
    if (typeof this.cantidad === 'number') {
      this.cantidad = this.cantidad.toFixed(2).replace('.', ',');
    }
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

    this.filteredSuggestions = this.amigos
      .filter(
        (amigo) =>
          !query ||
          (amigo.nombre.toLowerCase().includes(query) &&
            amigo.nombre.toLowerCase() !== query),
      )
      .slice(0, 8);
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
    const cantidadNum = parseImporte(this.cantidad);
    this.error = '';

    if (!nombreTrimmed) {
      this.error = 'Escribe el nombre';
      return;
    }
    if (!Number.isFinite(cantidadNum) || cantidadNum <= 0) {
      this.error = 'Escribe cuánto debe';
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
