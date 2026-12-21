import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  AlertController,
  ModalController,
  ToastController,
} from '@ionic/angular';
import { Subject } from 'rxjs';
import { filter, map, take, takeUntil } from 'rxjs/operators';

import {
  Gasto,
  GastoPhoto,
  GastosService,
  Participante,
} from '../../core/gastos/gastos.service';
import { PhotoService } from '../../core/photos/photo.service';
import { formatMoney } from '../../core/share/recordatorio.service';
import { PhotoViewerModalComponent } from '../../shared/photo-viewer-modal.component';
import { avatarClass, initial } from '../../core/ui/ui-helpers';
import { parseImporte } from '../modals/gasto-form-modal.component';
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
  public total = '';
  public readonly avatarClass = avatarClass;
  public readonly initial = initial;
  public participantes: Participante[] = [];
  public photos: GastoPhoto[] = [];
  public newPhotoDataUrls: string[] = [];
  public saving = false;

  private destroy$ = new Subject<void>();
  private activatedRoute = inject(ActivatedRoute);
  private router = inject(Router);
  private alertController = inject(AlertController);
  private modalController = inject(ModalController);
  private toastController = inject(ToastController);
  private gastosService = inject(GastosService);
  private photoService = inject(PhotoService);

  ngOnInit() {
    this.gastoId = this.activatedRoute.snapshot.paramMap.get(
      'gastoId',
    ) as string;

    // Se carga el gasto UNA vez: los cambios que llegan después de Firestore
    // no deben pisar lo que el usuario está editando.
    this.gastosService.gastos$
      .pipe(
        map((gastos) => gastos.find((g) => g.id === this.gastoId)),
        filter((found): found is Gasto => Boolean(found)),
        take(1),
        takeUntil(this.destroy$),
      )
      .subscribe((found) => {
        this.gasto = found;
        this.nombre = found.nombre;
        this.total = found.total.toFixed(2).replace('.', ',');
        this.participantes = found.participantes.map((p) => ({ ...p }));
        this.photos = found.photos.map((p) => ({ ...p }));
      });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  public async saveGasto(): Promise<void> {
    if (this.saving) return;
    const nombreTrimmed = String(this.nombre ?? '').trim();
    const totalNum = parseImporte(this.total);

    if (!nombreTrimmed || !Number.isFinite(totalNum) || totalNum <= 0) {
      await this.showError('Nombre y total son requeridos y deben ser válidos.');
      return;
    }

    this.saving = true;
    try {
      await this.gastosService.saveGasto(this.gastoId, {
        nombre: nombreTrimmed,
        total: totalNum,
        participantes: this.participantes,
        photos: this.photos,
        newPhotoDataUrls: this.newPhotoDataUrls,
      });

      const toast = await this.toastController.create({
        message: navigator.onLine
          ? 'Gasto actualizado'
          : 'Gasto guardado. Se sincronizará al tener conexión',
        duration: 2000,
        cssClass: 'white-toast',
        position: 'top',
      });
      await toast.present();
      this.router.navigate(['/folder', 'gastos']);
    } catch (error) {
      await this.showError(
        'No se pudo actualizar el gasto: ' +
          String((error as any)?.message || error),
      );
    } finally {
      this.saving = false;
    }
  }

  public async addParticipante(): Promise<void> {
    const modal = await this.modalController.create({
      component: ParticipanteFormModalComponent,
      cssClass: 'bm-sheet',
      breakpoints: [0, 0.6, 1],
      initialBreakpoint: 0.6,
      handle: true,
    });
    await modal.present();

    const { data } = await modal.onDidDismiss();
    if (!data) return;

    this.participantes = [
      ...this.participantes,
      {
        id: this.gastosService.newId(),
        nombre: data.nombre,
        cantidad: data.cantidad,
        haPagado: false,
      },
    ];
  }

  public async editParticipante(
    participante: Participante,
    index: number,
  ): Promise<void> {
    const modal = await this.modalController.create({
      component: ParticipanteFormModalComponent,
      cssClass: 'bm-sheet',
      breakpoints: [0, 0.6, 1],
      initialBreakpoint: 0.6,
      handle: true,
      componentProps: {
        nombre: participante.nombre,
        cantidad: participante.cantidad,
        isEdit: true,
      },
    });
    await modal.present();

    const { data } = await modal.onDidDismiss();
    if (!data) return;

    this.participantes[index] = {
      ...this.participantes[index],
      nombre: data.nombre,
      cantidad: data.cantidad,
    };
  }

  public async removeParticipante(index: number): Promise<void> {
    const alert = await this.alertController.create({
      header: 'Eliminar persona',
      message: 'Se quitará al guardar los cambios.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: () => {
            this.participantes = this.participantes.filter(
              (_, i) => i !== index,
            );
          },
        },
      ],
    });
    await alert.present();
  }

  public togglePagado(index: number): void {
    const p = this.participantes[index];
    this.participantes[index] = { ...p, haPagado: !p.haPagado };
  }

  public cancelEdit(): void {
    this.router.navigate(['/folder', 'gastos']);
  }

  public photoSrc(photo: GastoPhoto): string | null {
    return this.gastosService.photoSrc(photo);
  }

  public async openPhotoViewer(photos: (GastoPhoto | string)[], startIndex = 0) {
    const srcs = (photos || [])
      .map((p) => (typeof p === 'string' ? p : this.photoSrc(p)))
      .filter(Boolean) as string[];
    if (srcs.length === 0) return;
    const modal = await this.modalController.create({
      component: PhotoViewerModalComponent,
      componentProps: { photos: srcs, startIndex },
      cssClass: 'photo-viewer-modal',
    });
    await modal.present();
  }

  public addPhotoFromCamera(): Promise<void> {
    return this.addPhoto('camera');
  }

  public addPhotoFromGallery(): Promise<void> {
    return this.addPhoto('gallery');
  }

  public removeExistingPhoto(index: number): void {
    this.photos = this.photos.filter((_, i) => i !== index);
  }

  public removeNewPhoto(index: number): void {
    this.newPhotoDataUrls = this.newPhotoDataUrls.filter((_, i) => i !== index);
  }

  public money(cantidad: number): string {
    return formatMoney(cantidad);
  }

  private async addPhoto(source: 'camera' | 'gallery'): Promise<void> {
    try {
      const dataUrl = await this.photoService.pick(source);
      if (dataUrl) this.newPhotoDataUrls = [...this.newPhotoDataUrls, dataUrl];
    } catch (err: any) {
      if (String(err?.message || '').toLowerCase().includes('cancel')) return;
      const toast = await this.toastController.create({
        message:
          source === 'camera'
            ? 'No se pudo abrir la cámara'
            : 'No se pudo abrir la galería',
        duration: 1800,
        cssClass: 'white-toast',
        position: 'top',
      });
      await toast.present();
    }
  }

  private async showError(message: string): Promise<void> {
    const alert = await this.alertController.create({
      header: 'Error',
      message,
      buttons: [{ text: 'OK' }],
    });
    await alert.present();
  }
}
