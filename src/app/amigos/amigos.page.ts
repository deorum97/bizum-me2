import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import {
  AlertController,
  ModalController,
  ToastController,
} from '@ionic/angular';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import {
  Amigo,
  AmigoSummary,
  AmigosService,
} from '../core/amigos/amigos.service';
import {
  RecordatorioService,
  formatMoney,
} from '../core/share/recordatorio.service';
import { AmigoFormModalComponent } from './modals/amigo-form-modal.component';

@Component({
  selector: 'app-amigos',
  templateUrl: './amigos.page.html',
  styleUrls: ['./amigos.page.scss'],
  standalone: false,
})
export class AmigosPage implements OnInit, OnDestroy {
  public amigos: Amigo[] = [];
  private summaries = new Map<string, AmigoSummary>();
  private destroy$ = new Subject<void>();
  private alertController = inject(AlertController);
  private modalController = inject(ModalController);
  private toastController = inject(ToastController);
  private amigosService = inject(AmigosService);
  private recordatorio = inject(RecordatorioService);

  ngOnInit() {
    this.amigosService.amigos$
      .pipe(takeUntil(this.destroy$))
      .subscribe((amigos) => (this.amigos = amigos));
    this.amigosService.summaries$
      .pipe(takeUntil(this.destroy$))
      .subscribe((summaries) => (this.summaries = summaries));
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private summary(amigo: Amigo): AmigoSummary | undefined {
    return this.summaries.get(this.amigosService.summaryKey(amigo.nombre));
  }

  public getBalance(amigo: Amigo): number {
    return this.summary(amigo)?.balance || 0;
  }

  public getTotal(amigo: Amigo): number {
    return this.summary(amigo)?.total || 0;
  }

  public async recordar(amigo: Amigo): Promise<void> {
    await this.recordatorio.recordar(
      amigo.nombre,
      this.summary(amigo)?.pendientes ?? [],
    );
  }

  public async addAmigo(): Promise<void> {
    const modal = await this.modalController.create({
      component: AmigoFormModalComponent,
      componentProps: {},
    });
    await modal.present();

    const { data } = await modal.onDidDismiss();
    if (!data) return;
    try {
      await this.amigosService.createAmigo(data.nombre);
      await this.toast('Amigo añadido correctamente');
    } catch (error: any) {
      await this.toast(error?.message || 'Error al añadir el amigo');
    }
  }

  public async deleteAmigo(amigo: Amigo): Promise<void> {
    const confirm = await this.alertController.create({
      header: 'Eliminar amigo',
      message: `¿Seguro que quieres eliminar a ${amigo.nombre}?`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: async () => {
            await this.amigosService.deleteAmigo(amigo.id);
            await this.toast('Amigo eliminado');
          },
        },
      ],
    });
    await confirm.present();
  }

  public money(value: number): string {
    return formatMoney(value);
  }

  public getTotalBalance(): number {
    return this.amigos.reduce((sum, amigo) => sum + this.getBalance(amigo), 0);
  }

  private async toast(message: string): Promise<void> {
    const toast = await this.toastController.create({
      message,
      duration: 2000,
      cssClass: 'white-toast',
    });
    await toast.present();
  }
}
