import { Injectable, inject } from '@angular/core';
import { Share } from '@capacitor/share';
import { ToastController } from '@ionic/angular';

export interface LineaRecordatorio {
  gasto: string;
  cantidad: number;
}

const euros = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
});

export const formatMoney = (value: number): string =>
  euros.format(Number(value) || 0);

/** Abre la hoja de compartir de Android (WhatsApp, Telegram, SMS…). */
@Injectable({ providedIn: 'root' })
export class RecordatorioService {
  private readonly toastController = inject(ToastController);

  public async recordar(nombre: string, lineas: LineaRecordatorio[]) {
    const total = lineas.reduce((sum, l) => sum + l.cantidad, 0);
    if (total <= 0) return;

    const detalle = lineas
      .map((l) => `• ${l.gasto}: ${formatMoney(l.cantidad)}`)
      .join('\n');
    const text =
      `Hola ${nombre}, te recuerdo que tienes pendiente ${formatMoney(total)}` +
      (lineas.length > 1 || lineas[0]?.gasto ? `:\n${detalle}` : '.') +
      `\n\nPuedes hacerme un Bizum cuando puedas. ¡Gracias!`;

    try {
      const { value } = await Share.canShare();
      if (value) {
        await Share.share({ title: 'Recordatorio de pago', text });
        return;
      }
    } catch (err: any) {
      // El usuario cerró la hoja de compartir: no es un error.
      if (String(err?.message || '').toLowerCase().includes('cancel')) return;
    }

    try {
      await navigator.clipboard.writeText(text);
      const toast = await this.toastController.create({
        message: 'Recordatorio copiado al portapapeles',
        duration: 2000,
        cssClass: 'white-toast',
      });
      await toast.present();
    } catch {
      // Sin portapapeles disponible.
    }
  }
}
