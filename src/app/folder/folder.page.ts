import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import {
  AlertController,
  ModalController,
  ToastController,
  IonicModule,
} from '@ionic/angular';
import {
  GastosService,
  Gasto,
  Participante,
} from '../core/gastos/gastos.service';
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
  public inlineGastoNombre: string = '';
  public inlineGastoTotal: number | null = null;

  ngOnInit() {
    this.folder = this.activatedRoute.snapshot.paramMap.get('id') as string;

    this.gastosService.loadGastos();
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
    if (data) {
      const photoUrls = data.newPhotoDataUrls || [];
      try {
        const gastoId = await this.gastosService.createGasto(
          data.nombre,
          data.total,
          photoUrls,
        );

        if (photoUrls.length > 0) {
          const toast = await this.toastController.create({
            message: 'Gasto creado y fotos subidas',
            duration: 2000,
            cssClass: 'white-toast',
          });
          await toast.present();
        }
      } catch (err) {
        const toast = await this.toastController.create({
          message:
            'Error creando gasto: ' + String((err as any)?.message || err),
          duration: 3000,
          cssClass: 'white-toast',
        });
        await toast.present();
      }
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

  public onInlineModalOpen(): void {
    this.inlineGastoNombre = '';
    this.inlineGastoTotal = null;
  }

  public async saveModalGasto(modal: any): Promise<void> {
    const nombreTrimmed = String(this.inlineGastoNombre ?? '').trim();
    const totalNum = Number(this.inlineGastoTotal);

    if (!nombreTrimmed || !Number.isFinite(totalNum) || totalNum <= 0) {
      const toast = await this.toastController.create({
        message: 'Gasto agregado',
        duration: 1500,
        cssClass: 'white-toast',
      });
      await toast.present();
      return;
    }

    await this.gastosService.createGasto(nombreTrimmed, totalNum);
    try {
      await modal.dismiss();
    } catch (e) {}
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

  public money(value: number): string {
    return `${value.toFixed(2)} €`;
  }

  public participanteLabel(count: number): string {
    return count === 1 ? '1 persona' : `${count} personas`;
  }

  public firstPhotoSrc(gasto: Gasto): string | null {
    const firstPhoto = gasto.photos?.[0];
    if (!firstPhoto) return null;
    return firstPhoto.url || firstPhoto.localDataUrl || null;
  }

  public async openPhotoViewer(photos: any[], startIndex = 0) {
    const srcs = (photos || [])
      .map((p) => (typeof p === 'string' ? p : p?.url || p?.localDataUrl))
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
    this.router.navigate(['/folder', this.folder, 'edit', gastoId]);
  }
}
