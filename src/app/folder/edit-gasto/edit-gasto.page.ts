import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  AlertController,
  ToastController,
  ModalController,
} from '@ionic/angular';
import {
  GastosService,
  Gasto,
  Participante,
} from '../../core/gastos/gastos.service';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ParticipanteFormModalComponent } from '../modals/participante-form-modal.component';

@Component({
  selector: 'app-edit-gasto',
  templateUrl: './edit-gasto.page.html',
  styleUrls: ['./edit-gasto.page.scss'],
  standalone: false,
})
export class EditGastoPage implements OnInit, OnDestroy {
  public gasto: Gasto | null = null;
  public gastoId: string = '';
  public nombre: string = '';
  public total: number = 0;
  public participantes: Participante[] = [];

  private destroy$ = new Subject<void>();
  private activatedRoute = inject(ActivatedRoute);
  private router = inject(Router);
  private alertController = inject(AlertController);
  private modalController = inject(ModalController);
  private toastController = inject(ToastController);
  private gastosService = inject(GastosService);

  ngOnInit() {
    this.gastoId = this.activatedRoute.snapshot.paramMap.get(
      'gastoId',
    ) as string;

    this.gastosService.gastos$
      .pipe(takeUntil(this.destroy$))
      .subscribe((gastos) => {
        const found = gastos.find((e) => e.id === this.gastoId);
        if (found) {
          this.gasto = found;
          this.nombre = found.nombre;
          this.total = found.total;
          this.participantes = JSON.parse(JSON.stringify(found.participantes));
        }
      });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  public async saveGasto(): Promise<void> {
    const nombreTrimmed = String(this.nombre ?? '').trim();
    const totalNum = Number(this.total);

    if (!nombreTrimmed || !Number.isFinite(totalNum) || totalNum <= 0) {
      const alert = await this.alertController.create({
        header: 'Error',
        message: 'Nombre y total son requeridos y deben ser válidos.',
        buttons: [{ text: 'OK' }],
      });
      await alert.present();
      return;
    }

    try {
      await this.gastosService.updateGasto(
        this.gastoId,
        nombreTrimmed,
        totalNum,
      );

      // Sincronizar participantes: añadir nuevos, actualizar existentes y eliminar los borrados
      if (this.gasto) {
        const original = this.gasto.participantes || [];

        // Añadir o actualizar los participantes actuales
        for (const participante of this.participantes) {
          const originalParticipante = original.find(
            (d) => d.id === participante.id,
          );
          if (!originalParticipante) {
            // Nuevo participante: usar createParticipante (genera id en backend)
            await this.gastosService.createParticipante(
              this.gastoId,
              participante.nombre,
              participante.cantidad,
            );
          } else if (
            originalParticipante.nombre !== participante.nombre ||
            originalParticipante.cantidad !== participante.cantidad
          ) {
            // Existente modificado
            await this.gastosService.updateParticipante(
              this.gastoId,
              participante.id,
              participante.nombre,
              participante.cantidad,
            );
          }
        }

        // Eliminar los participantes que estaban y ya no están
        const currentIds = new Set(this.participantes.map((d) => d.id));
        for (const orig of original) {
          if (!currentIds.has(orig.id)) {
            await this.gastosService.removeParticipante(this.gastoId, orig.id);
          }
        }
      }

      const toast = await this.toastController.create({
        message: 'Gasto actualizado exitosamente',
        duration: 2000,
        color: 'success',
      });
      await toast.present();

      this.router.navigate(['/folder', 'gastos']);
    } catch (error) {
      const alert = await this.alertController.create({
        header: 'Error',
        message: 'No se pudo actualizar el gasto',
        buttons: [{ text: 'OK' }],
      });
      await alert.present();
    }
  }

  public async addParticipante(): Promise<void> {
    const modal = await this.modalController.create({
      component: ParticipanteFormModalComponent,
      componentProps: {},
    });

    await modal.present();

    const { data } = await modal.onDidDismiss();
    if (!data) return;

    const participanteId = Math.random().toString(36).substr(2, 9);
    this.participantes.push({
      id: participanteId,
      nombre: data.nombre,
      cantidad: data.cantidad,
      haPagado: false,
    });
  }

  public async editParticipante(
    participante: Participante,
    index: number,
  ): Promise<void> {
    const modal = await this.modalController.create({
      component: ParticipanteFormModalComponent,
      componentProps: {
        nombre: participante.nombre,
        cantidad: participante.cantidad,
        isEdit: true,
      },
    });

    await modal.present();

    const { data } = await modal.onDidDismiss();
    if (!data) return;

    this.participantes[index].nombre = data.nombre;
    this.participantes[index].cantidad = data.cantidad;
  }

  public async removeParticipante(index: number): Promise<void> {
    const alert = await this.alertController.create({
      header: 'Eliminar persona',
      message: 'Esta acción no se puede deshacer.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: () => {
            this.participantes.splice(index, 1);
          },
        },
      ],
    });

    await alert.present();
  }

  public cancelEdit(): void {
    this.router.navigate(['/folder', 'gastos']);
  }

  public money(cantidad: number): string {
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: 'EUR',
    }).format(cantidad);
  }
}
