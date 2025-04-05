import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-cierre-caja',
  imports: [CommonModule, FormsModule],
  templateUrl: './cierre-caja.component.html',
  styleUrl: './cierre-caja.component.scss'
})
export class CierreCajaComponent {
currentDate: string | number | Date | undefined;

}
