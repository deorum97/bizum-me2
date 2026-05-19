import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import {
  AlertController,
  ModalController,
  ToastController,
  IonicModule,
} from '@ionic/angular';
import { AmigosService, Amigo } from '../core/amigos/amigos.service';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AmigoFormModalComponent } from './modals/amigo-form-modal.component';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AmigoSummary } from '../core/amigos/amigos.service';

@Component({
  selector: 'app-amigos',
  templateUrl: './amigos.page.html',
  styleUrls: ['./amigos.page.scss'],
  standalone: false,
})
export class AmigosPage implements OnInit, OnDestroy {
  public amigos: Amigo[] = [];
  private destroy$ = new Subject<void>();
  private alertController = inject(AlertController);
  private modalController = inject(ModalController);
  private toastController = inject(ToastController);
  private amigosService = inject(AmigosService);

  private summaries: { [key: string]: AmigoSummary } = {};

  ngOnInit() {
    // Cargar amigos del usuario actual
    this.amigosService.loadAmigos();
    this.amigosService.amigos$
      .pipe(takeUntil(this.destroy$))
      .subscribe((amigos) => {
        this.amigos = amigos;
        // Cargar balance para cada amigo
        this.amigos.forEach((amigo) => {
          this.amigosService
            .calculateSummary(amigo.nombre)
            .pipe(takeUntil(this.destroy$))
            .subscribe((summary) => {
              this.summaries[amigo.id] = summary;
              amigo.total = summary.total;
              amigo.balance = summary.balance;
            });
        });
      });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  public getBalance(amigo: Amigo): number {
    return this.summaries[amigo.id]?.balance || 0;
  }

  public getTotal(amigo: Amigo): number {
    return this.summaries[amigo.id]?.total || 0;
  }

  public async addAmigo(): Promise<void> {
    const modal = await this.modalController.create({
      component: AmigoFormModalComponent,
      componentProps: {},
    });

    await modal.present();

    const { data } = await modal.onDidDismiss();
    if (data) {
      try {
        await this.amigosService.createAmigo(data.nombre);
        const toast = await this.toastController.create({
          message: 'Amigo añadido correctamente',
          duration: 2000,
          cssClass: 'white-toast',
        });
        await toast.present();
      } catch (error: any) {
        const toast = await this.toastController.create({
          message: error.message || 'Error al añadir el amigo',
          duration: 2000,
          cssClass: 'white-toast',
        });
        await toast.present();
      }
    }
  }

  public async deleteAmigo(amigo: Amigo): Promise<void> {
    const confirm = await this.alertController.create({
      header: 'Eliminar amigo',
      message: `¿Está seguro que quiere eliminar a ${amigo.nombre}?`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: async () => {
            await this.amigosService.deleteAmigo(amigo.id);
            const toast = await this.toastController.create({
              message: 'Amigo eliminado',
              duration: 2000,
              cssClass: 'white-toast',
            });
            await toast.present();
          },
        },
      ],
    });

    await confirm.present();
  }

  public money(value: number): string {
    return `${value.toFixed(2)} €`;
  }

  public getTotalBalance(): number {
    return this.amigos.reduce((sum, amigo) => sum + this.getBalance(amigo), 0);
  }
}
