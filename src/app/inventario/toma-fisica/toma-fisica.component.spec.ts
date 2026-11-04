import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TomaFisicaComponent } from './toma-fisica.component';

describe('TomaFisicaComponent', () => {
  let component: TomaFisicaComponent;
  let fixture: ComponentFixture<TomaFisicaComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TomaFisicaComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(TomaFisicaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
