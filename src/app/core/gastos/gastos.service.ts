import { Injectable, NgZone, inject } from '@angular/core';
import {
  Firestore,
  Timestamp,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from '@angular/fire/firestore';
import {
  Storage,
  deleteObject,
  getDownloadURL,
  ref,
  uploadString,
} from '@angular/fire/storage';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { BehaviorSubject, distinctUntilChanged, map } from 'rxjs';

import { AuthService } from '../auth/auth.service';
import { PhotoService } from '../photos/photo.service';

export interface Participante {
  id: string;
  nombre: string;
  cantidad: number;
  haPagado: boolean;
}

export interface GastoPhoto {
  id: string;
  url?: string;
  storagePath?: string;
  /** true mientras la foto solo está en el móvil y falta subirla. */
  pending?: boolean;
}

export interface Gasto {
  id: string;
  userId: string;
  nombre: string;
  total: number;
  participantes: Participante[];
  photos: GastoPhoto[];
  createdAt: Timestamp;
  expanded?: boolean;
}

export interface GastoChanges {
  nombre: string;
  total: number;
  participantes: Participante[];
  /** Fotos que se mantienen (ya existentes). */
  photos: GastoPhoto[];
  /** Fotos nuevas (data URL) para añadir. */
  newPhotoDataUrls: string[];
}

/**
 * Todas las escrituras van a la caché local de Firestore y NO esperan a que
 * el servidor confirme: así la app responde igual con o sin internet, y
 * Firestore sincroniza en cuanto hay conexión.
 */
@Injectable({
  providedIn: 'root',
})
export class GastosService {
  private readonly firestore = inject(Firestore);
  private readonly storage = inject(Storage);
  private readonly authService = inject(AuthService);
  private readonly photos = inject(PhotoService);
  private readonly zone = inject(NgZone);

  private readonly gastosSubject = new BehaviorSubject<Gasto[]>([]);
  public readonly gastos$ = this.gastosSubject.asObservable();

  private unsubscribe: (() => void) | null = null;
  private uid: string | null = null;
  private syncing = false;
  private readonly failedUploads = new Set<string>();

  constructor() {
    // Escucha los gastos del usuario con sesión y limpia todo al salir.
    this.authService.user$
      .pipe(
        map((user) => user?.uid ?? null),
        distinctUntilChanged(),
      )
      .subscribe((uid) => this.listen(uid));

    // Reintentar la subida de fotos al recuperar conexión o volver a la app.
    window.addEventListener('online', () => {
      this.failedUploads.clear();
      void this.syncPendingPhotos();
    });
    if (Capacitor.isNativePlatform()) {
      void App.addListener('resume', () => void this.syncPendingPhotos());
    }
  }

  /** Se mantiene por compatibilidad: la escucha ya arranca sola. */
  public loadGastos(): void {}

  public getGasto(gastoId: string): Gasto | undefined {
    return this.gastosSubject.value.find((g) => g.id === gastoId);
  }

  public photoSrc(photo: GastoPhoto): string | null {
    return this.photos.localSrc(photo.id) ?? photo.url ?? null;
  }

  public async createGasto(
    nombre: string,
    total: number,
    photoDataUrls: string[] = [],
    participantes: { nombre: string; cantidad: number }[] = [],
  ): Promise<string> {
    const uid = this.requireUid();
    const gastoRef = doc(collection(this.firestore, 'gastos'));
    const photos = await this.storeNewPhotos(gastoRef.id, photoDataUrls);

    this.write(
      setDoc(gastoRef, {
        userId: uid,
        nombre,
        total,
        participantes: participantes.map((p) => ({
          id: this.newId(),
          nombre: p.nombre,
          cantidad: p.cantidad,
          haPagado: false,
        })),
        photos,
        createdAt: Timestamp.now(),
      }),
    );
    void this.syncPendingPhotos();
    return gastoRef.id;
  }

  /** Guarda todos los cambios de la pantalla de edición en una sola escritura. */
  public async saveGasto(gastoId: string, changes: GastoChanges) {
    const current = this.getGasto(gastoId);
    const keptIds = new Set(changes.photos.map((p) => p.id));
    const removed = (current?.photos ?? []).filter((p) => !keptIds.has(p.id));
    const added = await this.storeNewPhotos(
      gastoId,
      changes.newPhotoDataUrls,
    );

    this.write(
      updateDoc(doc(this.firestore, 'gastos', gastoId), {
        nombre: changes.nombre,
        total: changes.total,
        participantes: changes.participantes.map((p) => ({
          id: p.id,
          nombre: p.nombre,
          cantidad: p.cantidad,
          haPagado: Boolean(p.haPagado),
        })),
        photos: [...changes.photos, ...added].map((p) => this.cleanPhoto(p)),
      }),
    );

    removed.forEach((photo) => void this.deletePhotoFiles(photo));
    void this.syncPendingPhotos();
  }

  public async deleteGasto(gastoId: string): Promise<void> {
    const gasto = this.getGasto(gastoId);
    this.write(deleteDoc(doc(this.firestore, 'gastos', gastoId)));
    (gasto?.photos ?? []).forEach((photo) => void this.deletePhotoFiles(photo));
  }

  public async createParticipante(
    gastoId: string,
    nombre: string,
    cantidad: number,
  ): Promise<void> {
    this.updateParticipantes(gastoId, (list) => [
      ...list,
      { id: this.newId(), nombre, cantidad, haPagado: false },
    ]);
  }

  public async removeParticipante(
    gastoId: string,
    participanteId: string,
  ): Promise<void> {
    this.updateParticipantes(gastoId, (list) =>
      list.filter((p) => p.id !== participanteId),
    );
  }

  public async updateParticipantePago(
    gastoId: string,
    participanteId: string,
    haPagado: boolean,
  ): Promise<void> {
    this.updateParticipantes(gastoId, (list) =>
      list.map((p) => (p.id === participanteId ? { ...p, haPagado } : p)),
    );
  }

  public newId(): string {
    return this.photos.createPhotoId();
  }

  // ---------------------------------------------------------------------

  private listen(uid: string | null): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.uid = uid;
    this.gastosSubject.next([]);
    if (!uid) return;

    const q = query(
      collection(this.firestore, 'gastos'),
      where('userId', '==', uid),
    );

    this.unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const expandedById = new Map(
          this.gastosSubject.value.map((g) => [g.id, Boolean(g.expanded)]),
        );
        const gastos = snapshot.docs
          .map((d) => this.toGasto(d.id, d.data(), expandedById.get(d.id)))
          .sort(
            (a, b) =>
              (b.createdAt?.toMillis?.() ?? 0) -
              (a.createdAt?.toMillis?.() ?? 0),
          );
        this.zone.run(() => this.gastosSubject.next(gastos));
        void this.syncPendingPhotos();
      },
      (err) => console.warn('Error escuchando gastos', err),
    );
  }

  private toGasto(id: string, data: any, expanded = false): Gasto {
    const photos = Array.isArray(data.photos) ? data.photos : [];
    return {
      id,
      userId: data.userId,
      nombre: data.nombre || data.title || '',
      total: Number(data.total) || 0,
      participantes: (data.participantes || []).map((p: any) => ({
        id: String(p.id),
        nombre: p.nombre,
        cantidad: Number(p.cantidad) || 0,
        haPagado: Boolean(p.haPagado),
      })),
      photos: photos
        .filter((p: any) => p && p.id)
        .map((p: any) => this.cleanPhoto(p)),
      createdAt: data.createdAt,
      expanded,
    };
  }

  private cleanPhoto(photo: any): GastoPhoto {
    const clean: GastoPhoto = { id: String(photo.id) };
    if (typeof photo.url === 'string') clean.url = photo.url;
    if (typeof photo.storagePath === 'string')
      clean.storagePath = photo.storagePath;
    if (photo.pending && !clean.url) clean.pending = true;
    return clean;
  }

  private updateParticipantes(
    gastoId: string,
    change: (list: Participante[]) => Participante[],
  ): void {
    const gasto = this.getGasto(gastoId);
    if (!gasto) return;
    this.write(
      updateDoc(doc(this.firestore, 'gastos', gastoId), {
        participantes: change(gasto.participantes),
      }),
    );
  }

  /** Guarda las fotos en el móvil y devuelve las entradas pendientes de subir. */
  private async storeNewPhotos(
    gastoId: string,
    dataUrls: string[],
  ): Promise<GastoPhoto[]> {
    const uid = this.requireUid();
    const result: GastoPhoto[] = [];
    for (const dataUrl of dataUrls) {
      if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/'))
        continue;
      const id = await this.photos.saveLocal(dataUrl);
      result.push({
        id,
        storagePath: `gastos/${uid}/${gastoId}/${id}.jpg`,
        pending: true,
      });
    }
    return result;
  }

  /** Sube a Storage las fotos que se hicieron sin conexión. */
  private async syncPendingPhotos(): Promise<void> {
    if (this.syncing || !this.uid || !navigator.onLine) return;
    this.syncing = true;
    try {
      await this.photos.whenReady();
      for (const gasto of this.gastosSubject.value) {
        for (const photo of gasto.photos) {
          if (!photo.pending || !photo.storagePath) continue;
          if (!this.photos.hasLocal(photo.id)) continue;
          if (this.failedUploads.has(photo.id)) continue;
          await this.uploadPhoto(gasto.id, photo);
        }
      }
    } finally {
      this.syncing = false;
    }
  }

  private async uploadPhoto(gastoId: string, photo: GastoPhoto) {
    try {
      const base64 = await this.photos.readBase64(photo.id);
      if (!base64 || !photo.storagePath) return;
      const storageRef = ref(this.storage, photo.storagePath);
      await uploadString(storageRef, base64, 'base64', {
        contentType: 'image/jpeg',
      });
      const url = await getDownloadURL(storageRef);

      const gasto = this.getGasto(gastoId);
      if (!gasto) return;
      this.write(
        updateDoc(doc(this.firestore, 'gastos', gastoId), {
          photos: gasto.photos.map((p) =>
            p.id === photo.id
              ? { id: p.id, url, storagePath: photo.storagePath }
              : this.cleanPhoto(p),
          ),
        }),
      );
    } catch (err) {
      // Se reintentará al recuperar la conexión.
      this.failedUploads.add(photo.id);
      console.warn('No se pudo subir la foto, se reintentará', err);
    }
  }

  private async deletePhotoFiles(photo: GastoPhoto): Promise<void> {
    await this.photos.deleteLocal(photo.id);
    if (!photo.storagePath || photo.pending) return;
    try {
      await deleteObject(ref(this.storage, photo.storagePath));
    } catch {
      // Ya no existe o no hay conexión.
    }
  }

  private write(operation: Promise<unknown>): void {
    operation.catch((err) => console.error('Error guardando en Firestore', err));
  }

  private requireUid(): string {
    if (!this.uid) throw new Error('No hay sesión iniciada');
    return this.uid;
  }
}
