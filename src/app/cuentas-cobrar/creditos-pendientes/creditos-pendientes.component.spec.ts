import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CreditosPendientesComponent } from './creditos-pendientes.component';

describe('CreditosPendientesComponent', () => {
  let component: CreditosPendientesComponent;
  let fixture: ComponentFixture<CreditosPendientesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CreditosPendientesComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CreditosPendientesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
