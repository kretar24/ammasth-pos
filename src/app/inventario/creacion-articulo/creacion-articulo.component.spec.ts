import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CreacionArticuloComponent } from './creacion-articulo.component';

describe('CreacionArticuloComponent', () => {
  let component: CreacionArticuloComponent;
  let fixture: ComponentFixture<CreacionArticuloComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CreacionArticuloComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CreacionArticuloComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
