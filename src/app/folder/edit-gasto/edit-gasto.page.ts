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
  GastoPhoto,
} from '../../core/gastos/gastos.service';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ParticipanteFormModalComponent } from '../modals/participante-form-modal.component';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { PhotoViewerModalComponent } from '../../shared/photo-viewer-modal.component';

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
  public photos: GastoPhoto[] = [];
  public newPhotoDataUrls: string[] = [];
  private removedPhotoIds: string[] = [];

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
          this.photos = JSON.parse(JSON.stringify(found.photos || []));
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

      for (const photoId of this.removedPhotoIds) {
        await this.gastosService.removePhotoFromGasto(this.gastoId, photoId);
      }

      if (this.newPhotoDataUrls.length > 0) {
        await this.gastosService.addPhotosToGasto(
          this.gastoId,
          this.newPhotoDataUrls,
        );
        const toast = await this.toastController.create({
          message: 'Fotos subidas correctamente',
          duration: 1800,
          color: 'success',
        });
        await toast.present();
      }

      if (this.gasto) {
        const original = this.gasto.participantes || [];
        // comprobar lo qeu se cambia y actualizar y añadir gente
        for (const participante of this.participantes) {
          const originalParticipante = original.find(
            (d) => d.id === participante.id,
          );
          if (!originalParticipante) {
            await this.gastosService.createParticipante(
              this.gastoId,
              participante.nombre,
              participante.cantidad,
            );
          } else if (
            originalParticipante.nombre !== participante.nombre ||
            originalParticipante.cantidad !== participante.cantidad
          ) {
            await this.gastosService.updateParticipante(
              this.gastoId,
              participante.id,
              participante.nombre,
              participante.cantidad,
            );
          }
        }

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
        message:
          'No se pudo actualizar el gasto: ' +
          String((error as any)?.message || error),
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

  public photoSrc(photo: GastoPhoto): string | null {
    return photo.url || photo.localDataUrl || null;
  }

  public async openPhotoViewer(photos: any[], startIndex = 0) {
    const srcs = (photos || [])
      .map((p) => (typeof p === 'string' ? p : p?.url || p?.localDataUrl))
      .filter(Boolean) as string[];
    if (this.newPhotoDataUrls.length > 0) srcs.push(...this.newPhotoDataUrls);
    if (srcs.length === 0) return;
    const modal = await this.modalController.create({
      component: PhotoViewerModalComponent,
      componentProps: { photos: srcs, startIndex },
      cssClass: 'photo-viewer-modal',
    });
    await modal.present();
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
      this.newPhotoDataUrls = [...this.newPhotoDataUrls, compressed];
    } catch (_) {
      const toast = await this.toastController.create({
        message: 'No se pudo abrir la camara',
        duration: 1800,
        color: 'warning',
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
      this.newPhotoDataUrls = [...this.newPhotoDataUrls, compressed];
    } catch (_) {
      const toast = await this.toastController.create({
        message: 'No se pudo abrir la galeria',
        duration: 1800,
        color: 'warning',
      });
      await toast.present();
    }
  }

  public removeExistingPhoto(index: number): void {
    const target = this.photos[index];
    if (!target) return;
    this.photos.splice(index, 1);
    if (target.id) {
      this.removedPhotoIds = [...this.removedPhotoIds, target.id];
    }
  }

  public removeNewPhoto(index: number): void {
    this.newPhotoDataUrls = this.newPhotoDataUrls.filter((_, i) => i !== index);
  }

  public money(cantidad: number): string {
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: 'EUR',
    }).format(cantidad);
  }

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
