import { TestBed } from '@angular/core/testing';
import { IonicModule, ModalController } from '@ionic/angular';
import { of } from 'rxjs';

import { AmigosService } from '../../core/amigos/amigos.service';
import { PhotoService } from '../../core/photos/photo.service';
import { GastoFormModalComponent } from './gasto-form-modal.component';

describe('GastoFormModalComponent: partes iguales', () => {
  let form: GastoFormModalComponent;
  let dismiss: jasmine.Spy;

  beforeEach(() => {
    dismiss = jasmine.createSpy('dismiss');
    TestBed.configureTestingModule({
      imports: [IonicModule.forRoot(), GastoFormModalComponent],
      providers: [
        { provide: AmigosService, useValue: { amigos$: of([]) } },
        { provide: PhotoService, useValue: {} },
      ],
    });
    TestBed.overrideProvider(ModalController, { useValue: { dismiss } });
    form = TestBed.createComponent(GastoFormModalComponent).componentInstance;
    form.nombre = 'Cena';
    form.incluirme = false;
    ['Ana', 'Luis', 'Eva'].forEach((n) => form.toggleAmigo(n));
  });

  it('guarda cantidades que suman el total', async () => {
    form.total = '20';
    expect(form.resumenReparto.replace(/\s/g, ' ')).toBe(
      '6,66 € o 6,67 € cada uno',
    );
    await form.save();
    const { participantes } = dismiss.calls.mostRecent().args[0];
    expect(participantes.map((p: any) => p.cantidad)).toEqual([
      6.67, 6.67, 6.66,
    ]);
  });

  it('no guarda si a alguien le tocan 0 €', async () => {
    form.total = '0,02';
    await form.save();
    expect(form.error).toContain('demasiado pequeño');
    expect(dismiss).not.toHaveBeenCalled();
  });
});
