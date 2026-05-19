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
import { Observable, BehaviorSubject } from 'rxjs';

export interface Participante {
  id: string;
  nombre: string;
  cantidad: number;
  haPagado: boolean;
}

export interface Gasto {
  id: string;
  userId: string;
  nombre: string;
  total: number;
  participantes: Participante[];
  createdAt: Timestamp;
  expanded?: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class GastosService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);
  private gastosSubject = new BehaviorSubject<Gasto[]>([]);
  public gastos$ = this.gastosSubject.asObservable();

  private unsubscribe: (() => void) | null = null;

  public loadGastos(): void {
    const user = this.auth.currentUser;
    if (!user) return;

    // Cancelar suscripción anterior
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
        return {
          id: doc.id,
          userId: data.userId,
          nombre: data.nombre || data.title || '',
          total: data.total,
          // map field from Firestore: preferir campo 'participantes'
          participantes: (data.participantes || []).map(
            (participante: any) => ({
              id: participante.id,
              nombre: participante.nombre,
              cantidad: participante.cantidad,
              haPagado: Boolean(participante.haPagado),
            }),
          ),
          createdAt: data.createdAt,
          expanded: expandedById.get(doc.id) || false,
        } as Gasto;
      });
      this.gastosSubject.next(gastos);
    });
  }

  public async createGasto(nombre: string, total: number): Promise<void> {
    const user = this.auth.currentUser;
    if (!user) throw new Error('No user logged in');

    await addDoc(collection(this.firestore, 'gastos'), {
      userId: user.uid,
      nombre,
      total,
      // store under the new field name 'participantes'
      participantes: [],
      createdAt: Timestamp.now(),
    });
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
      // update the stored field name 'participantes'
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
  ): Promise<void> {
    const gastoDoc = doc(this.firestore, 'gastos', gastoId);
    const batch = writeBatch(this.firestore);
    batch.update(gastoDoc, { nombre, total });
    await batch.commit();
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
}
