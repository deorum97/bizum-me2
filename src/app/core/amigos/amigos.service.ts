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
import { Observable, BehaviorSubject, map } from 'rxjs';

export interface Amigo {
  id: string;
  userId: string;
  nombre: string;
  total: number;
  balance: number;
  createdAt: Timestamp;
}

export interface AmigoSummary {
  total: number;
  balance: number;
}

@Injectable({
  providedIn: 'root',
})
export class AmigosService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private amigosSubject = new BehaviorSubject<Amigo[]>([]);
  public amigos$ = this.amigosSubject.asObservable();

  private unsubscribe: (() => void) | null = null;

  public loadAmigos(): void {
    const user = this.auth.currentUser;
    if (!user) return;

    // Cancelar suscripción anterior
    if (this.unsubscribe) this.unsubscribe();

    const q = query(
      collection(this.firestore, 'amigos'),
      where('userId', '==', user.uid),
    );

    this.unsubscribe = onSnapshot(q, (snapshot) => {
      const amigos = snapshot.docs.map((doc) => {
        const data = doc.data() as any;
        return {
          id: doc.id,
          userId: data.userId,
          nombre: data.nombre,
          total: data.total || 0,
          balance: 0, // Se calcula dinamicamente
          createdAt: data.createdAt,
        } as Amigo;
      });
      this.amigosSubject.next(amigos);
    });
  }

  /**
   * Calcula el total gastado y el balance de un amigo a partir de la colección de gastos.
   */
  public calculateSummary(amigoNombre: string): Observable<AmigoSummary> {
    const user = this.auth.currentUser;
    if (!user) {
      return new Observable((observer) => {
        observer.next({ total: 0, balance: 0 });
        observer.complete();
      });
    }

    const q = query(
      collection(this.firestore, 'gastos'),
      where('userId', '==', user.uid),
    );

    return new Observable((observer) => {
      const unsubscribe = onSnapshot(q, (snapshot) => {
        let total = 0;
        let balance = 0;
        const normalizedName = amigoNombre.trim().toLowerCase();

        snapshot.docs.forEach((doc) => {
          const data = doc.data() as any;
          const participantes = data.participantes || [];
          const gastoTotal = Number(data.total) || 0;
          const participante = participantes.find(
            (p: any) =>
              String(p.nombre || '')
                .trim()
                .toLowerCase() === normalizedName,
          );
          if (participante) {
            total += gastoTotal;
            if (!Boolean(participante.haPagado)) {
              balance += Number(participante.cantidad) || 0;
            }
          }
        });
        observer.next({ total, balance });
      });

      return () => unsubscribe();
    });
  }

  public calculateBalance(amigoNombre: string): Observable<number> {
    return this.calculateSummary(amigoNombre).pipe(
      map((summary) => summary.balance),
    );
  }

  /**
   * Obtiene los amigos con balance calculado
   */
  public getAmigosWithBalance(): Observable<Amigo[]> {
    return this.amigos$.pipe(
      map((amigos) => {
        return amigos.map((amigo) => {
          // El balance se calcula en el componente usando calculateBalance
          return amigo;
        });
      }),
    );
  }

  public async createAmigo(nombre: string): Promise<void> {
    const user = this.auth.currentUser;
    if (!user) throw new Error('No user logged in');

    // Verificar si el amigo ya existe
    const existingAmigo = this.amigosSubject.value.find(
      (a) => a.nombre.toLowerCase() === nombre.toLowerCase(),
    );

    if (existingAmigo) {
      throw new Error('Este amigo ya existe');
    }

    await addDoc(collection(this.firestore, 'amigos'), {
      userId: user.uid,
      nombre,
      total: 0,
      createdAt: Timestamp.now(),
    });
  }

  public async deleteAmigo(amigoId: string): Promise<void> {
    await deleteDoc(doc(this.firestore, 'amigos', amigoId));
  }

  public ngOnDestroy(): void {
    if (this.unsubscribe) this.unsubscribe();
  }
}
