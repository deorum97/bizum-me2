import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import {
  ActionSheetController,
  AlertController,
  ModalController,
  ToastController,
} from '@ionic/angular';
import { combineLatest, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { AuthService } from '../core/auth/auth.service';
import {
  Gasto,
  GastoPhoto,
  GastosService,
  Participante,
} from '../core/gastos/gastos.service';
import {
  formatMoney,
  RecordatorioService,
} from '../core/share/recordatorio.service';
import {
  avatarClass,
  formatShortDate,
  initial,
  plural,
} from '../core/ui/ui-helpers';
import { PhotoViewerModalComponent } from '../shared/photo-viewer-modal.component';
import { GastoFormModalComponent } from './modals/gasto-form-modal.component';
import { ParticipanteFormModalComponent } from './modals/participante-form-modal.component';

export type Filtro = 'todos' | 'pendientes' | 'saldados';

interface GastoVista {
  gasto: Gasto;
  thumb: string | null;
  meta: string;
  pendiente: number;
  pagados: number;
  progreso: number;
  estado: 'pendiente' | 'saldado' | 'sin-personas';
  pendientes: Participante[];
}

@Component({
  selector: 'app-folder',
  templateUrl: './folder.page.html',
  styleUrls: ['./folder.page.scss'],
  standalone: false,
})
export class FolderPage implements OnInit, OnDestroy {
  public vistas: GastoVista[] = [];
  public filtradas: GastoVista[] = [];
  public filtro: Filtro = 'todos';
  public totalPendiente = 0;
  public totalCobrado = 0;
  public totalRepartido = 0;
  public abiertos = 0;
  public userInitials = '';
  public fabHidden = false;
  private lastScrollTop = 0;
  public readonly avatarClass = avatarClass;
  public readonly initial = initial;

  private readonly expanded = new Set<string>();
  private destroy$ = new Subject<void>();
  private actionSheet = inject(ActionSheetController);
  private alertController = inject(AlertController);
  private modalController = inject(ModalController);
  private toastController = inject(ToastController);
  private gastosService = inject(GastosService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private recordatorio = inject(RecordatorioService);

  ngOnInit() {
    combineLatest([this.gastosService.gastos$, this.authService.user$])
      .pipe(takeUntil(this.destroy$))
      .subscribe(([gastos, user]) => {
        const name = user?.displayName || user?.email || '';
        this.userInitials = name
          .split(/[\s@.]+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((w) => w[0].toUpperCase())
          .join('');
        this.build(gastos);
      });
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ---- Vista -----------------------------------------------------------

  private build(gastos: Gasto[]): void {
    this.vistas = gastos.map((gasto) => {
      const personas = gasto.participantes;
      const pendientes = personas.filter((p) => !p.haPagado);
      const repartido = personas.reduce((s, p) => s + p.cantidad, 0);
      const pendiente = pendientes.reduce((s, p) => s + p.cantidad, 0);
      const pagados = personas.length - pendientes.length;
      const fecha = formatShortDate(gasto.createdAt);
      return {
        gasto,
        thumb: this.firstPhotoSrc(gasto),
        meta: [fecha, plural(personas.length, 'persona', 'personas')]
          .filter(Boolean)
          .join(' · '),
        pendiente,
        pagados,
        progreso: repartido > 0 ? Math.round(((repartido - pendiente) / repartido) * 100) : 0,
        estado:
          personas.length === 0
            ? 'sin-personas'
            : pendientes.length > 0
              ? 'pendiente'
              : 'saldado',
        pendientes,
      } as GastoVista;
    });

    this.totalPendiente = this.vistas.reduce((s, v) => s + v.pendiente, 0);
    this.totalRepartido = gastos.reduce(
      (s, g) => s + g.participantes.reduce((a, p) => a + p.cantidad, 0),
      0,
    );
    this.totalCobrado = this.totalRepartido - this.totalPendiente;
    this.abiertos = this.vistas.filter((v) => v.estado === 'pendiente').length;
    this.applyFilter();
  }

  private applyFilter(): void {
    this.filtradas = this.vistas.filter((v) =>
      this.filtro === 'pendientes'
        ? v.estado === 'pendiente'
        : this.filtro === 'saldados'
          ? v.estado === 'saldado'
          : true,
    );
  }

  public setFiltro(filtro: Filtro): void {
    this.filtro = filtro;
    this.applyFilter();
  }

  public get saldados(): number {
    return this.vistas.filter((v) => v.estado === 'saldado').length;
  }

  public get progresoGlobal(): number {
    return this.totalRepartido > 0
      ? Math.round((this.totalCobrado / this.totalRepartido) * 100)
      : 0;
  }

  public isExpanded(gasto: Gasto): boolean {
    return this.expanded.has(gasto.id);
  }

  public toggleDetails(gasto: Gasto): void {
    if (this.expanded.has(gasto.id)) this.expanded.delete(gasto.id);
    else this.expanded.add(gasto.id);
  }

  /** Esconde el botón "Nuevo gasto" al bajar y lo enseña al subir. */
  public onScroll(event: CustomEvent): void {
    const top = (event.detail as any)?.scrollTop ?? 0;
    const delta = top - this.lastScrollTop;
    if (top < 40) this.fabHidden = false;
    else if (delta > 6) this.fabHidden = true;
    else if (delta < -6) this.fabHidden = false;
    this.lastScrollTop = top;
  }

  public money(value: number): string {
    return formatMoney(value);
  }

  public goProfile(): void {
    this.router.navigateByUrl('/profile');
  }

  // ---- Acciones --------------------------------------------------------

  public async addGasto(): Promise<void> {
    const modal = await this.modalController.create({
      component: GastoFormModalComponent,
      cssClass: 'bm-sheet',
      breakpoints: [0, 1],
      initialBreakpoint: 1,
      handle: true,
    });
    await modal.present();

    const { data } = await modal.onDidDismiss();
    if (!data) return;
    try {
      const id = await this.gastosService.createGasto(
        data.nombre,
        data.total,
        data.newPhotoDataUrls || [],
        data.participantes || [],
      );
      if ((data.participantes || []).length > 0) this.expanded.add(id);
      await this.toast('Gasto creado');
    } catch (err) {
      await this.toast(
        'Error creando gasto: ' + String((err as any)?.message || err),
      );
    }
  }

  public async openActions(gasto: Gasto): Promise<void> {
    const sheet = await this.actionSheet.create({
      header: gasto.nombre,
      cssClass: 'bm-actions',
      buttons: [
        {
          text: 'Editar',
          icon: 'create-outline',
          handler: () => this.editGasto(gasto.id),
        },
        {
          text: 'Eliminar',
          icon: 'trash-outline',
          role: 'destructive',
          handler: () => {
            void this.deleteGasto(gasto.id);
          },
        },
        { text: 'Cancelar', role: 'cancel', icon: 'close' },
      ],
    });
    await sheet.present();
  }

  public async deleteGasto(gastoId: string): Promise<void> {
    const confirm = await this.alertController.create({
      header: 'Eliminar gasto',
      message: 'Se borrará el gasto con sus personas y fotos.',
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

  public async addParticipante(gasto: Gasto): Promise<void> {
    const modal = await this.modalController.create({
      component: ParticipanteFormModalComponent,
      cssClass: 'bm-sheet',
      breakpoints: [0, 0.6, 1],
      initialBreakpoint: 0.6,
      handle: true,
    });
    await modal.present();

    const { data } = await modal.onDidDismiss();
    if (data) {
      await this.gastosService.createParticipante(
        gasto.id,
        data.nombre,
        data.cantidad,
      );
      this.expanded.add(gasto.id);
    }
  }

  public async togglePago(gasto: Gasto, participante: Participante) {
    await this.gastosService.updateParticipantePago(
      gasto.id,
      participante.id,
      !participante.haPagado,
    );
  }

  public async recordar(vista: GastoVista): Promise<void> {
    const pendientes = vista.pendientes;
    if (pendientes.length === 1) {
      await this.recordarA(vista.gasto, pendientes[0]);
      return;
    }
    const sheet = await this.actionSheet.create({
      header: '¿A quién se lo recuerdas?',
      cssClass: 'bm-actions',
      buttons: [
        ...pendientes.map((p) => ({
          text: `${p.nombre} · ${this.money(p.cantidad)}`,
          handler: () => {
            void this.recordarA(vista.gasto, p);
          },
        })),
        { text: 'Cancelar', role: 'cancel' },
      ],
    });
    await sheet.present();
  }

  private async recordarA(gasto: Gasto, p: Participante): Promise<void> {
    await this.recordatorio.recordar(p.nombre, [
      { gasto: gasto.nombre, cantidad: p.cantidad },
    ]);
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

  private firstPhotoSrc(gasto: Gasto): string | null {
    for (const photo of gasto.photos ?? []) {
      const src = this.gastosService.photoSrc(photo);
      if (src) return src;
    }
    return null;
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
