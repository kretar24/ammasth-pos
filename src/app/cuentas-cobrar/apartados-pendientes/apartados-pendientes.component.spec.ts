import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApartadosPendientesComponent } from './apartados-pendientes.component';

describe('ApartadosPendientesComponent', () => {
  let component: ApartadosPendientesComponent;
  let fixture: ComponentFixture<ApartadosPendientesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ApartadosPendientesComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ApartadosPendientesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
