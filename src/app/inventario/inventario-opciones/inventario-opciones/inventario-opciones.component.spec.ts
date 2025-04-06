import { ComponentFixture, TestBed } from '@angular/core/testing';

import { InventarioOpcionesComponent } from './inventario-opciones.component';

describe('InventarioOpcionesComponent', () => {
  let component: InventarioOpcionesComponent;
  let fixture: ComponentFixture<InventarioOpcionesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InventarioOpcionesComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(InventarioOpcionesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
