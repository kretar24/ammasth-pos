import { ComponentFixture, TestBed } from '@angular/core/testing';

import { FacturaOpcionesComponent } from './factura-opciones.component';

describe('FacturaOpcionesComponent', () => {
  let component: FacturaOpcionesComponent;
  let fixture: ComponentFixture<FacturaOpcionesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FacturaOpcionesComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(FacturaOpcionesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
