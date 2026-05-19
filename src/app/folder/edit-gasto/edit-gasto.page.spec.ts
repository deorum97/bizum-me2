import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EditGastoPage } from './edit-gasto.page';

describe('EditGastoPage', () => {
  let component: EditGastoPage;
  let fixture: ComponentFixture<EditGastoPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [EditGastoPage],
    }).compileComponents();

    fixture = TestBed.createComponent(EditGastoPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
