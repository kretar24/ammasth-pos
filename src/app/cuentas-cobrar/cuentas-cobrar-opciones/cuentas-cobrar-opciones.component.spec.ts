import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CuentasCobrarOpcionesComponent } from './cuentas-cobrar-opciones.component';

describe('CuentasCobrarOpcionesComponent', () => {
  let component: CuentasCobrarOpcionesComponent;
  let fixture: ComponentFixture<CuentasCobrarOpcionesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CuentasCobrarOpcionesComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CuentasCobrarOpcionesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
