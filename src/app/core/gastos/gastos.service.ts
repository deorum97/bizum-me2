import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  collection,
  query,
  where,
  onSnapshot,
  addDoc,
  deleteDoc,
  doc,
  writeBatch,
  Timestamp,
} from '@angular/fire/firestore';
import { Auth } from '@angular/fire/auth';
import {
  Storage,
  ref,
  uploadString,
  getDownloadURL,
  deleteObject,
} from '@angular/fire/storage';
import { Observable, BehaviorSubject } from 'rxjs';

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
  localDataUrl?: string;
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

@Injectable({
  providedIn: 'root',
})
export class GastosService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private readonly storage = inject(Storage);
  private gastosSubject = new BehaviorSubject<Gasto[]>([]);
  public gastos$ = this.gastosSubject.asObservable();

  private readonly photoCachePrefix = 'gasto-photo-cache:';
  private unsubscribe: (() => void) | null = null;

  public loadGastos(): void {
    const user = this.auth.currentUser;
    if (!user) return;

    if (this.unsubscribe) this.unsubscribe();

    const q = query(
      collection(this.firestore, 'gastos'),
      where('userId', '==', user.uid),
    );

    this.unsubscribe = onSnapshot(q, (snapshot) => {
      const expandedById = new Map(
        this.gastosSubject.value.map((gasto) => [
          gasto.id,
          Boolean(gasto.expanded),
        ]),
      );
      const gastos = snapshot.docs.map((doc) => {
        const data = doc.data() as any;
        const photosFromDb = Array.isArray(data.photos) ? data.photos : [];
        const cacheByPhotoId = this.readPhotoCache(doc.id);

        return {
          id: doc.id,
          userId: data.userId,
          nombre: data.nombre || data.title || '',
          total: data.total,
          participantes: (data.participantes || []).map(
            (participante: any) => ({
              id: participante.id,
              nombre: participante.nombre,
              cantidad: participante.cantidad,
              haPagado: Boolean(participante.haPagado),
            }),
          ),
          photos: photosFromDb.map((photo: any) => ({
            id: String(photo.id || this.createPhotoId()),
            url: typeof photo.url === 'string' ? photo.url : undefined,
            storagePath:
              typeof photo.storagePath === 'string'
                ? photo.storagePath
                : undefined,
            localDataUrl:
              typeof cacheByPhotoId[String(photo.id)] === 'string'
                ? cacheByPhotoId[String(photo.id)]
                : undefined,
          })),
          createdAt: data.createdAt,
          expanded: expandedById.get(doc.id) || false,
        } as Gasto;
      });
      this.gastosSubject.next(gastos);
    });
  }

  public async createGasto(
    nombre: string,
    total: number,
    photoDataUrls: string[] = [],
  ): Promise<string> {
    const user = this.auth.currentUser;
    if (!user) throw new Error('No user logged in');

    const gastoRef = await addDoc(collection(this.firestore, 'gastos'), {
      userId: user.uid,
      nombre,
      total,
      participantes: [],
      photos: [],
      createdAt: Timestamp.now(),
    });

    if (photoDataUrls.length === 0) return gastoRef.id;

    const photos = await this.uploadPhotos(
      user.uid,
      gastoRef.id,
      photoDataUrls,
    );
    const batch = writeBatch(this.firestore);
    batch.update(gastoRef, {
      photos: photos.map((photo) => ({
        id: photo.id,
        url: photo.url,
        storagePath: photo.storagePath,
      })),
    });
    await batch.commit();
    this.writePhotoCache(gastoRef.id, photos);
    return gastoRef.id;
  }

  public async deleteGasto(gastoId: string): Promise<void> {
    await deleteDoc(doc(this.firestore, 'gastos', gastoId));
  }

  public async createParticipante(
    gastoId: string,
    nombre: string,
    cantidad: number,
  ): Promise<void> {
    const participanteId = Math.random().toString(36).substr(2, 9);
    const gastoDoc = doc(this.firestore, 'gastos', gastoId);

    const batch = writeBatch(this.firestore);
    const gasto = this.gastosSubject.value.find((e) => e.id === gastoId);

    if (gasto) {
      const updatedParticipantes = [
        ...gasto.participantes,
        { id: participanteId, nombre, cantidad, haPagado: false },
      ];
      batch.update(gastoDoc, { participantes: updatedParticipantes });
      await batch.commit();
    }
  }

  public async removeParticipante(
    gastoId: string,
    participanteId: string,
  ): Promise<void> {
    const gastoDoc = doc(this.firestore, 'gastos', gastoId);
    const gasto = this.gastosSubject.value.find((e) => e.id === gastoId);

    if (gasto) {
      const updatedParticipantes = gasto.participantes.filter(
        (participante) => participante.id !== participanteId,
      );
      const batch = writeBatch(this.firestore);
      batch.update(gastoDoc, { participantes: updatedParticipantes });
      await batch.commit();
    }
  }

  public async updateGasto(
    gastoId: string,
    nombre: string,
    total: number,
    photos?: GastoPhoto[],
  ): Promise<void> {
    const gastoDoc = doc(this.firestore, 'gastos', gastoId);
    const batch = writeBatch(this.firestore);
    const payload: any = { nombre, total };
    if (Array.isArray(photos)) {
      payload.photos = photos.map((photo) => ({
        id: photo.id,
        url: photo.url,
        storagePath: photo.storagePath,
      }));
      this.writePhotoCache(gastoId, photos);
    }
    batch.update(gastoDoc, payload);
    await batch.commit();
  }

  public async addPhotosToGasto(
    gastoId: string,
    photoDataUrls: string[],
  ): Promise<void> {
    if (!Array.isArray(photoDataUrls) || photoDataUrls.length === 0) return;

    const user = this.auth.currentUser;
    if (!user) throw new Error('No user logged in');

    const gasto = this.gastosSubject.value.find((e) => e.id === gastoId);
    if (!gasto) return;

    const uploadedPhotos = await this.uploadPhotos(
      user.uid,
      gastoId,
      photoDataUrls,
    );
    const mergedPhotos = [...(gasto.photos || []), ...uploadedPhotos];

    const gastoDoc = doc(this.firestore, 'gastos', gastoId);
    const batch = writeBatch(this.firestore);
    batch.update(gastoDoc, {
      photos: mergedPhotos.map((photo) => ({
        id: photo.id,
        url: photo.url,
        storagePath: photo.storagePath,
      })),
    });
    await batch.commit();
    this.writePhotoCache(gastoId, mergedPhotos);
  }

  public async removePhotoFromGasto(
    gastoId: string,
    photoId: string,
  ): Promise<void> {
    const gasto = this.gastosSubject.value.find((e) => e.id === gastoId);
    if (!gasto) return;

    const photoToRemove = (gasto.photos || []).find(
      (photo) => photo.id === photoId,
    );
    const remainingPhotos = (gasto.photos || []).filter(
      (photo) => photo.id !== photoId,
    );

    if (photoToRemove?.storagePath) {
      try {
        await deleteObject(ref(this.storage, photoToRemove.storagePath));
      } catch (_) {
        // Si el archivo ya no existe en storage no hace nada para ue no casque
      }
    }

    const gastoDoc = doc(this.firestore, 'gastos', gastoId);
    const batch = writeBatch(this.firestore);
    batch.update(gastoDoc, {
      photos: remainingPhotos.map((photo) => ({
        id: photo.id,
        url: photo.url,
        storagePath: photo.storagePath,
      })),
    });
    await batch.commit();
    this.writePhotoCache(gastoId, remainingPhotos);
  }

  public async updateParticipante(
    gastoId: string,
    participanteId: string,
    nombre: string,
    cantidad: number,
  ): Promise<void> {
    const gastoDoc = doc(this.firestore, 'gastos', gastoId);
    const gasto = this.gastosSubject.value.find((e) => e.id === gastoId);

    if (gasto) {
      const updatedParticipantes = gasto.participantes.map((participante) =>
        participante.id === participanteId
          ? {
              id: participanteId,
              nombre,
              cantidad,
              haPagado: Boolean(participante.haPagado),
            }
          : participante,
      );
      const batch = writeBatch(this.firestore);
      batch.update(gastoDoc, { participantes: updatedParticipantes });
      await batch.commit();
    }
  }

  public async updateParticipantePago(
    gastoId: string,
    participanteId: string,
    haPagado: boolean,
  ): Promise<void> {
    const gastoDoc = doc(this.firestore, 'gastos', gastoId);
    const gasto = this.gastosSubject.value.find((e) => e.id === gastoId);

    if (gasto) {
      const updatedParticipantes = gasto.participantes.map((participante) =>
        participante.id === participanteId
          ? {
              ...participante,
              haPagado,
            }
          : participante,
      );
      const batch = writeBatch(this.firestore);
      batch.update(gastoDoc, { participantes: updatedParticipantes });
      await batch.commit();
    }
  }

  public ngOnDestroy(): void {
    if (this.unsubscribe) this.unsubscribe();
  }

  private async uploadPhotos(
    userId: string,
    gastoId: string,
    photoDataUrls: string[],
  ): Promise<GastoPhoto[]> {
    const uploaded: GastoPhoto[] = [];

    for (const rawDataUrl of photoDataUrls) {
      const dataUrl = this.sanitizeDataUrl(rawDataUrl);
      if (!dataUrl) continue;

      const photoId = this.createPhotoId();
      const storagePath = `gastos/${userId}/${gastoId}/${photoId}.jpg`;
      const storageRef = ref(this.storage, storagePath);

      try {
        await uploadString(storageRef, dataUrl, 'data_url');
        const url = await getDownloadURL(storageRef);

        uploaded.push({
          id: photoId,
          url,
          storagePath,
          localDataUrl: dataUrl,
        });
      } catch (err) {
        console.error('uploadPhotos failed for', storagePath, err);
        throw new Error(
          `Error subiendo foto a ${storagePath}: ${String((err as any)?.message || err)}`,
        );
      }
    }

    return uploaded;
  }

  private sanitizeDataUrl(value: string): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed.startsWith('data:image/')) return null;
    return trimmed;
  }

  private createPhotoId(): string {
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }

  private readPhotoCache(gastoId: string): Record<string, string> {
    try {
      const raw = localStorage.getItem(`${this.photoCachePrefix}${gastoId}`);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return typeof parsed === 'object' && parsed ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  private writePhotoCache(gastoId: string, photos: GastoPhoto[]): void {
    try {
      const cache: Record<string, string> = {};
      for (const photo of photos) {
        if (photo.id && photo.localDataUrl) {
          cache[photo.id] = photo.localDataUrl;
        }
      }
      localStorage.setItem(
        `${this.photoCachePrefix}${gastoId}`,
        JSON.stringify(cache),
      );
    } catch (_) {}
  }
}
