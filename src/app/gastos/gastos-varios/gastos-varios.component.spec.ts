import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GastosVariosComponent } from './gastos-varios.component';

describe('GastosVariosComponent', () => {
  let component: GastosVariosComponent;
  let fixture: ComponentFixture<GastosVariosComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GastosVariosComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(GastosVariosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
