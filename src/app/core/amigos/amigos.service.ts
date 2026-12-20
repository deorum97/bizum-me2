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
  where,
} from '@angular/fire/firestore';
import {
  BehaviorSubject,
  Observable,
  combineLatest,
  distinctUntilChanged,
  map,
  shareReplay,
} from 'rxjs';

import { AuthService } from '../auth/auth.service';
import { GastosService } from '../gastos/gastos.service';

export interface Amigo {
  id: string;
  userId: string;
  nombre: string;
  total: number;
  balance: number;
  createdAt: Timestamp;
}

export interface DeudaPendiente {
  gasto: string;
  cantidad: number;
}

export interface AmigoSummary {
  total: number;
  balance: number;
  pendientes: DeudaPendiente[];
}

const normalize = (nombre: string) =>
  String(nombre || '')
    .trim()
    .toLowerCase();

@Injectable({
  providedIn: 'root',
})
export class AmigosService {
  private readonly firestore = inject(Firestore);
  private readonly authService = inject(AuthService);
  private readonly gastosService = inject(GastosService);
  private readonly zone = inject(NgZone);

  private readonly amigosSubject = new BehaviorSubject<Amigo[]>([]);
  public readonly amigos$ = this.amigosSubject.asObservable();

  /**
   * Resumen de cada amigo (por nombre normalizado), calculado a partir de la
   * lista de gastos que ya está en memoria: no hace lecturas extra.
   */
  public readonly summaries$: Observable<Map<string, AmigoSummary>> =
    combineLatest([this.amigos$, this.gastosService.gastos$]).pipe(
      map(([amigos, gastos]) => {
        const result = new Map<string, AmigoSummary>();
        for (const amigo of amigos) {
          result.set(normalize(amigo.nombre), {
            total: 0,
            balance: 0,
            pendientes: [],
          });
        }
        for (const gasto of gastos) {
          for (const p of gasto.participantes) {
            const summary = result.get(normalize(p.nombre));
            if (!summary) continue;
            summary.total += p.cantidad;
            if (!p.haPagado) {
              summary.balance += p.cantidad;
              summary.pendientes.push({
                gasto: gasto.nombre,
                cantidad: p.cantidad,
              });
            }
          }
        }
        return result;
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

  private unsubscribe: (() => void) | null = null;
  private uid: string | null = null;

  constructor() {
    this.authService.user$
      .pipe(
        map((user) => user?.uid ?? null),
        distinctUntilChanged(),
      )
      .subscribe((uid) => this.listen(uid));
  }

  /** Se mantiene por compatibilidad: la escucha ya arranca sola. */
  public loadAmigos(): void {}

  public summaryKey(nombre: string): string {
    return normalize(nombre);
  }

  public async createAmigo(nombre: string): Promise<void> {
    if (!this.uid) throw new Error('No hay sesión iniciada');

    const exists = this.amigosSubject.value.some(
      (a) => normalize(a.nombre) === normalize(nombre),
    );
    if (exists) throw new Error('Este amigo ya existe');

    setDoc(doc(collection(this.firestore, 'amigos')), {
      userId: this.uid,
      nombre: nombre.trim(),
      total: 0,
      createdAt: Timestamp.now(),
    }).catch((err) => console.error('Error guardando amigo', err));
  }

  public async deleteAmigo(amigoId: string): Promise<void> {
    deleteDoc(doc(this.firestore, 'amigos', amigoId)).catch((err) =>
      console.error('Error borrando amigo', err),
    );
  }

  private listen(uid: string | null): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.uid = uid;
    this.amigosSubject.next([]);
    if (!uid) return;

    const q = query(
      collection(this.firestore, 'amigos'),
      where('userId', '==', uid),
    );
    this.unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const amigos = snapshot.docs
          .map((d) => {
            const data = d.data() as any;
            return {
              id: d.id,
              userId: data.userId,
              nombre: data.nombre,
              total: 0,
              balance: 0,
              createdAt: data.createdAt,
            } as Amigo;
          })
          .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
        this.zone.run(() => this.amigosSubject.next(amigos));
      },
      (err) => console.warn('Error escuchando amigos', err),
    );
  }
}
