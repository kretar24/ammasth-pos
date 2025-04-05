import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ClientesOpcionesComponent } from './clientes-opciones.component';

describe('ClientesOpcionesComponent', () => {
  let component: ClientesOpcionesComponent;
  let fixture: ComponentFixture<ClientesOpcionesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClientesOpcionesComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ClientesOpcionesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
