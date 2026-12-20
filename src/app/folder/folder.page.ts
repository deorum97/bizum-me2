import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import {
  AlertController,
  ModalController,
  ToastController,
} from '@ionic/angular';
import {
  GastosService,
  Gasto,
  GastoPhoto,
  Participante,
} from '../core/gastos/gastos.service';
import {
  RecordatorioService,
  formatMoney,
} from '../core/share/recordatorio.service';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ActivatedRoute, Router } from '@angular/router';
import { GastoFormModalComponent } from './modals/gasto-form-modal.component';
import { ParticipanteFormModalComponent } from './modals/participante-form-modal.component';
import { PhotoViewerModalComponent } from '../shared/photo-viewer-modal.component';

@Component({
  selector: 'app-folder',
  templateUrl: './folder.page.html',
  styleUrls: ['./folder.page.scss'],
  standalone: false,
})
export class FolderPage implements OnInit, OnDestroy {
  public folder!: string;
  public gastos: Gasto[] = [];
  private destroy$ = new Subject<void>();
  private activatedRoute = inject(ActivatedRoute);
  private alertController = inject(AlertController);
  private modalController = inject(ModalController);
  private toastController = inject(ToastController);
  private gastosService = inject(GastosService);
  private router = inject(Router);
  private recordatorio = inject(RecordatorioService);

  ngOnInit() {
    this.folder = this.activatedRoute.snapshot.paramMap.get('id') as string;

    this.gastosService.gastos$
      .pipe(takeUntil(this.destroy$))
      .subscribe((gastos) => {
        this.gastos = gastos;
      });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  public totalParticipantes(gasto: Gasto): number {
    return gasto.participantes.reduce(
      (sum, participante) =>
        participante.haPagado ? sum : sum + participante.cantidad,
      0,
    );
  }

  public async addGasto(): Promise<void> {
    const modal = await this.modalController.create({
      component: GastoFormModalComponent,
      componentProps: {},
    });

    await modal.present();

    const { data } = await modal.onDidDismiss();
    if (!data) return;
    try {
      await this.gastosService.createGasto(
        data.nombre,
        data.total,
        data.newPhotoDataUrls || [],
      );
      await this.toast('Gasto creado');
    } catch (err) {
      await this.toast(
        'Error creando gasto: ' + String((err as any)?.message || err),
      );
    }
  }

  public async deleteGasto(gastoId: string): Promise<void> {
    const confirm = await this.alertController.create({
      header: 'Eliminar gasto',
      message: 'Esta acción no se puede deshacer.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: async () => {
            await this.gastosService.deleteGasto(gastoId);
          },
        },
      ],
    });

    await confirm.present();
  }

  public toggleDetails(gasto: Gasto): void {
    gasto.expanded = !gasto.expanded;
  }

  public async addParticipante(gasto: Gasto): Promise<void> {
    const modal = await this.modalController.create({
      component: ParticipanteFormModalComponent,
      componentProps: {},
    });

    await modal.present();

    const { data } = await modal.onDidDismiss();
    if (data) {
      await this.gastosService.createParticipante(
        gasto.id,
        data.nombre,
        data.cantidad,
      );
      gasto.expanded = true;
    }
  }

  public async removeParticipante(
    gasto: Gasto,
    participanteId: string,
  ): Promise<void> {
    await this.gastosService.removeParticipante(gasto.id, participanteId);
  }

  public async toggleParticipantePago(
    gasto: Gasto,
    participanteId: string,
    haPagado: boolean,
  ): Promise<void> {
    await this.gastosService.updateParticipantePago(
      gasto.id,
      participanteId,
      haPagado,
    );
  }

  public async recordarParticipante(
    gasto: Gasto,
    participante: Participante,
  ): Promise<void> {
    await this.recordatorio.recordar(participante.nombre, [
      { gasto: gasto.nombre, cantidad: participante.cantidad },
    ]);
  }

  public money(value: number): string {
    return formatMoney(value);
  }

  private async toast(message: string): Promise<void> {
    const toast = await this.toastController.create({
      message,
      duration: 2000,
      cssClass: 'white-toast',
    });
    await toast.present();
  }

  public participanteLabel(count: number): string {
    return count === 1 ? '1 persona' : `${count} personas`;
  }

  public firstPhotoSrc(gasto: Gasto): string | null {
    for (const photo of gasto.photos ?? []) {
      const src = this.gastosService.photoSrc(photo);
      if (src) return src;
    }
    return null;
  }

  public async openPhotoViewer(photos: GastoPhoto[], startIndex = 0) {
    const srcs = (photos || [])
      .map((p) => this.gastosService.photoSrc(p))
      .filter(Boolean) as string[];
    if (srcs.length === 0) return;
    const modal = await this.modalController.create({
      component: PhotoViewerModalComponent,
      componentProps: { photos: srcs, startIndex },
      cssClass: 'photo-viewer-modal',
    });
    await modal.present();
  }

  public editGasto(gastoId: string): void {
    this.router.navigate(['/folder', 'gastos', 'edit', gastoId]);
  }
}
