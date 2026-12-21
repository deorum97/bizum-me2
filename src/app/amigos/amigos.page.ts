import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import {
  ActionSheetController,
  AlertController,
  ModalController,
  ToastController,
} from '@ionic/angular';
import { combineLatest, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import {
  Amigo,
  AmigoSummary,
  AmigosService,
} from '../core/amigos/amigos.service';
import {
  formatMoney,
  RecordatorioService,
} from '../core/share/recordatorio.service';
import { avatarClass, initial } from '../core/ui/ui-helpers';
import { AmigoFormModalComponent } from './modals/amigo-form-modal.component';

interface AmigoVista {
  amigo: Amigo;
  summary: AmigoSummary;
  detalle: string;
}

@Component({
  selector: 'app-amigos',
  templateUrl: './amigos.page.html',
  styleUrls: ['./amigos.page.scss'],
  standalone: false,
})
export class AmigosPage implements OnInit, OnDestroy {
  public busqueda = '';
  public deudores: AmigoVista[] = [];
  public alDia: AmigoVista[] = [];
  public totalAmigos = 0;
  public readonly avatarClass = avatarClass;
  public readonly initial = initial;

  private todas: AmigoVista[] = [];
  private destroy$ = new Subject<void>();
  private actionSheet = inject(ActionSheetController);
  private alertController = inject(AlertController);
  private modalController = inject(ModalController);
  private toastController = inject(ToastController);
  private amigosService = inject(AmigosService);
  private recordatorio = inject(RecordatorioService);

  ngOnInit() {
    combineLatest([this.amigosService.amigos$, this.amigosService.summaries$])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([amigos, summaries]) => {
        this.totalAmigos = amigos.length;
        this.todas = amigos.map((amigo) => {
          const summary = summaries.get(
            this.amigosService.summaryKey(amigo.nombre),
          ) ?? { total: 0, balance: 0, pendientes: [] };
          return { amigo, summary, detalle: this.detalle(summary) };
        });
        this.applyFilter();
      });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  public onSearch(): void {
    this.applyFilter();
  }

  private applyFilter(): void {
    const q = this.busqueda.trim().toLowerCase();
    const visibles = this.todas.filter(
      (v) => !q || v.amigo.nombre.toLowerCase().includes(q),
    );
    this.deudores = visibles
      .filter((v) => v.summary.balance > 0)
      .sort((a, b) => b.summary.balance - a.summary.balance);
    this.alDia = visibles.filter((v) => v.summary.balance <= 0);
  }

  private detalle(summary: AmigoSummary): string {
    const gastos = [...new Set(summary.pendientes.map((p) => p.gasto))];
    if (gastos.length === 1) return gastos[0];
    if (gastos.length > 1) return `${gastos.length} gastos pendientes`;
    if (summary.total > 0) return `Ha pagado ${formatMoney(summary.total)} en total`;
    return 'Sin gastos todavía';
  }

  public money(value: number): string {
    return formatMoney(value);
  }

  public async recordar(v: AmigoVista): Promise<void> {
    await this.recordatorio.recordar(v.amigo.nombre, v.summary.pendientes);
  }

  public async addAmigo(): Promise<void> {
    const modal = await this.modalController.create({
      component: AmigoFormModalComponent,
      cssClass: 'bm-sheet',
      breakpoints: [0, 0.45, 1],
      initialBreakpoint: 0.45,
      handle: true,
    });
    await modal.present();

    const { data } = await modal.onDidDismiss();
    if (!data) return;
    try {
      await this.amigosService.createAmigo(data.nombre);
      await this.toast('Amigo añadido');
    } catch (error: any) {
      await this.toast(error?.message || 'No se pudo añadir el amigo');
    }
  }

  public async openActions(v: AmigoVista): Promise<void> {
    const sheet = await this.actionSheet.create({
      header: v.amigo.nombre,
      cssClass: 'bm-actions',
      buttons: [
        {
          text: 'Eliminar amigo',
          icon: 'trash-outline',
          role: 'destructive',
          handler: () => {
            void this.deleteAmigo(v.amigo);
          },
        },
        { text: 'Cancelar', role: 'cancel', icon: 'close' },
      ],
    });
    await sheet.present();
  }

  private async deleteAmigo(amigo: Amigo): Promise<void> {
    const confirm = await this.alertController.create({
      header: 'Eliminar amigo',
      message: `¿Seguro que quieres eliminar a ${amigo.nombre}? Sus gastos no se borran.`,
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

  private async toast(message: string): Promise<void> {
    const toast = await this.toastController.create({
      message,
      duration: 2000,
      cssClass: 'white-toast',
      position: 'top',
    });
    await toast.present();
  }
}
