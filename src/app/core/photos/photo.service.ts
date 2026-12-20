import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Directory, Filesystem } from '@capacitor/filesystem';

const PHOTO_DIR = 'gasto-photos';

/**
 * Gestiona las fotos en el propio dispositivo:
 * - hacer o elegir fotos y comprimirlas,
 * - guardarlas en el almacenamiento de la app para que se vean sin internet,
 * - leerlas para subirlas a Firebase Storage cuando vuelve la conexión.
 */
@Injectable({ providedIn: 'root' })
export class PhotoService {
  private baseUri: string | null = null;
  private readonly localIds = new Set<string>();
  /** En web no hay sistema de archivos accesible por URL: se guardan en memoria. */
  private readonly memory = new Map<string, string>();
  private readonly ready: Promise<void>;

  constructor() {
    this.ready = this.init();
  }

  public whenReady(): Promise<void> {
    return this.ready;
  }

  public createPhotoId(): string {
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }

  /** Abre la cámara o la galería y devuelve la foto ya comprimida (data URL). */
  public async pick(source: 'camera' | 'gallery'): Promise<string | null> {
    const photo = await Camera.getPhoto({
      quality: 75,
      allowEditing: false,
      source: source === 'camera' ? CameraSource.Camera : CameraSource.Photos,
      resultType: CameraResultType.DataUrl,
    });
    if (!photo.dataUrl) return null;
    return this.compress(photo.dataUrl);
  }

  /** Guarda la foto en el dispositivo y devuelve su id. */
  public async saveLocal(dataUrl: string, photoId = this.createPhotoId()) {
    await this.ready;
    if (Capacitor.isNativePlatform()) {
      await Filesystem.writeFile({
        path: `${PHOTO_DIR}/${photoId}.jpg`,
        data: this.toBase64(dataUrl),
        directory: Directory.Data,
        recursive: true,
      });
    } else {
      this.memory.set(photoId, dataUrl);
    }
    this.localIds.add(photoId);
    return photoId;
  }

  public hasLocal(photoId: string): boolean {
    return this.localIds.has(photoId);
  }

  /** URL que se puede poner en un <img> para una foto guardada en el móvil. */
  public localSrc(photoId: string): string | null {
    if (!this.localIds.has(photoId)) return null;
    if (!Capacitor.isNativePlatform()) return this.memory.get(photoId) ?? null;
    if (!this.baseUri) return null;
    return Capacitor.convertFileSrc(`${this.baseUri}/${photoId}.jpg`);
  }

  /** Contenido en base64 (sin cabecera) para subirlo a Storage. */
  public async readBase64(photoId: string): Promise<string | null> {
    await this.ready;
    if (!this.localIds.has(photoId)) return null;
    if (!Capacitor.isNativePlatform()) {
      const dataUrl = this.memory.get(photoId);
      return dataUrl ? this.toBase64(dataUrl) : null;
    }
    try {
      const file = await Filesystem.readFile({
        path: `${PHOTO_DIR}/${photoId}.jpg`,
        directory: Directory.Data,
      });
      return typeof file.data === 'string' ? file.data : null;
    } catch {
      this.localIds.delete(photoId);
      return null;
    }
  }

  public async deleteLocal(photoId: string): Promise<void> {
    this.localIds.delete(photoId);
    this.memory.delete(photoId);
    if (!Capacitor.isNativePlatform()) return;
    try {
      await Filesystem.deleteFile({
        path: `${PHOTO_DIR}/${photoId}.jpg`,
        directory: Directory.Data,
      });
    } catch {
      // Ya no existía.
    }
  }

  private async init(): Promise<void> {
    this.clearLegacyCache();
    if (!Capacitor.isNativePlatform()) return;
    try {
      await Filesystem.mkdir({
        path: PHOTO_DIR,
        directory: Directory.Data,
        recursive: true,
      }).catch(() => undefined);
      const { uri } = await Filesystem.getUri({
        path: PHOTO_DIR,
        directory: Directory.Data,
      });
      this.baseUri = uri.replace(/\/$/, '');
      const { files } = await Filesystem.readdir({
        path: PHOTO_DIR,
        directory: Directory.Data,
      });
      for (const file of files) {
        if (file.name.endsWith('.jpg')) {
          this.localIds.add(file.name.replace(/\.jpg$/, ''));
        }
      }
    } catch (err) {
      console.error('No se pudo preparar la carpeta de fotos', err);
    }
  }

  /** La versión anterior guardaba fotos en base64 en localStorage: se limpia. */
  private clearLegacyCache(): void {
    try {
      Object.keys(localStorage)
        .filter((key) => key.startsWith('gasto-photo-cache:'))
        .forEach((key) => localStorage.removeItem(key));
    } catch {
      // localStorage no disponible.
    }
  }

  private toBase64(dataUrl: string): string {
    const comma = dataUrl.indexOf(',');
    return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  }

  private compress(dataUrl: string): Promise<string> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 1400;
        const ratio = Math.min(maxSide / img.width, maxSide / img.height, 1);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * ratio);
        canvas.height = Math.round(img.height * ratio);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }
}
