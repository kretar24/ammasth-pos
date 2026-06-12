import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../supabase.service';
import { StorageService } from '../../storage.service';
import { Router, RouterModule } from '@angular/router';

@Component({
  selector: 'app-cierre-caja',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './cierre-caja.component.html',
  styleUrl: './cierre-caja.component.scss'
})
export class CierreCajaComponent {
currentDate: Date = new Date();
companyId: number = 0;
salesList: any[] = [];
efectivo: number = 0;
cantEfectivo: number = 0;
tarjeta: number = 0;
cantTarjeta: number = 0;
sinpe: number = 0;
cantSinpe: number = 0;
transferencia: number = 0;
cantTransferencia: number = 0;
gastos: number = 0;
montoInicial: number = 0;

paymentsList: any[] = [];
montoCredito: number = 0;
montoContado: number = 0;
montoApartado: number = 0;
contador50mil: number = 0;
contador20mil: number = 0;
contador10mil: number = 0;
contador5mil: number = 0;
contador2mil: number = 0;
contador1mil: number = 0;
contador500: number = 0;
contador200: number = 0;
contador100: number = 0;
contador50: number = 0;
contador25: number = 0;
contador10: number = 0;
contador5: number = 0;
tipoCierre: string = '';

showDifferenceModal: boolean = false;
hasDifference: boolean = false;
mostrarModal: boolean = false;

totalContado: number = 0;
notasCierre: string = '';

isReportPrinted: boolean = false;
fechaInicial: string = "";//new Date().toISOString().split('T')[0];

constructor(private supabase: SupabaseService, private storage: StorageService, private route: Router) { }

  async ngOnInit() {
    this.companyId = this.storage.getItem('companyId');
  }

  async loadSales() {
    this.salesList = await this.supabase.getSalesForDayByCompany(this.companyId);

    for (const sale of this.salesList) {
      if (sale.doctype == 'Factura Crédito')
        this.montoCredito = sale.amount;
      else if (sale.doctype == 'Factura Contado')
        this.montoContado = sale.amount;
      else if (sale.doctype == 'Apartado')
        this.montoApartado = sale.amount;
    }
  }

  async loadPayments () {
    this.paymentsList = await this.supabase.getPaymentsForDayByCompany(this.companyId);
    this.gastos = this.paymentsList[0].expensesamount;

    for (const payment of this.paymentsList) {

      if (payment.paymenttype == 'Efectivo') {
        this.efectivo = payment.amount;
        this.cantEfectivo = payment.canttrans;
      }
      else if (payment.paymenttype == 'Tarjeta') {
        this.tarjeta = payment.amount;
        this.cantTarjeta = payment.canttrans;
      }
      else if (payment.paymenttype == 'SINPE' || payment.paymenttype == 'Sinpe') {
        this.sinpe += payment.amount;
        this.cantSinpe += payment.canttrans;
      }
      else if (payment.paymenttype == 'Transferencia') {
        this.transferencia = payment.amount;
        this.cantTransferencia = payment.canttrans;
      }
    }
  }

  calcularTotal() {
    this.totalContado = 
      (this.contador50mil || 0) * 50000 +
      (this.contador20mil || 0) * 20000 +
      (this.contador10mil || 0) * 10000 +
      (this.contador5mil || 0) * 5000 +
      (this.contador2mil || 0) * 2000 +
      (this.contador1mil || 0) * 1000 +
      (this.contador500 || 0) * 500 +
      (this.contador100 || 0) * 100 +
      (this.contador50 || 0) * 50 +
      (this.contador25 || 0) * 25 +
      (this.contador10 || 0) * 10 +
      (this.contador5 || 0) * 5;
  }

  verificarDiferencias() {
    if (this.tipoCierre === 'cajachica') {
    //   // Lógica existente para cierre de caja general
    //   this.hasDifference = (this.efectivo - this.gastos) !== this.totalContado;
    // } else {
    //   // Para caja chica, verificar que el conteo final sea igual al inicial
      this.hasDifference = this.montoInicial !== this.totalContado;
    }
    this.showDifferenceModal = true;
  }

  cerrarModalDiferencias() {
    this.showDifferenceModal = false;
    this.hasDifference = false;
    this.isReportPrinted = false;
    this.tipoCierre = '';
    this.notasCierre = '';
    this.montoInicial = 0;
    this.totalContado = 0;
    this.efectivo = 0;
    this.cantEfectivo = 0;
    this.tarjeta = 0;
    this.cantTarjeta = 0;
    this.sinpe = 0;
    this.cantSinpe = 0;
    this.transferencia = 0;
    this.cantTransferencia = 0;
    this.gastos = 0;
    this.montoCredito = 0;
    this.montoContado = 0;
    this.montoApartado = 0;
    this.resetContadores();
  }
  
  procesarCierre() {
    if (this.hasDifference && !this.notasCierre.trim()) {
      // Si hay diferencia y no hay notas, mostrar error
      alert('Por favor, ingrese una nota explicando la diferencia encontrada.');
      return;
    }

    this.mostrarVistaPrevia();
    this.notasCierre = '';
  }

  async crearCierre(htmlReport: string) {
    const resultado = await this.supabase.createCashClosureByCompany(this.totalContado, (this.efectivo - this.gastos), this.contador50mil, this.contador20mil, this.contador10mil, this.contador5mil, this.contador2mil, this.contador1mil, this.contador500, this.contador100, this.contador50, this.contador25, this.contador10, this.contador5, this.tipoCierre, this.notasCierre, this.companyId, htmlReport);
    alert(resultado);
    this.cerrarModalDiferencias();
    
  }

  async validarTipoCierre() {
    if (this.tipoCierre === 'cajachica') {
      // Reiniciar valores para caja chica
      this.montoContado = 0;
      this.montoCredito = 0;
      this.montoApartado = 0;
      this.efectivo = 0;
      this.tarjeta = 0;
      this.sinpe = 0;
      this.transferencia = 0;
      
      // Reiniciar contadores si es necesario
      this.resetContadores();
    } else {
      // const check = await this.supabase.checkClosuByCompany(this.companyId);

      // if (check === 'Cerrado') {
      //   alert('Ya se ha realizado el cierre de caja del día de hoy.');
      //   return;
      // } else {
        await this.loadSales();
        await this.loadPayments();
      // }
    }
  }

  resetContadores() {
    this.contador50mil = 0;
    this.contador20mil = 0;
    this.contador10mil = 0;
    this.contador5mil = 0;
    this.contador2mil = 0;
    this.contador1mil = 0;
    this.contador500 = 0;
    this.contador100 = 0;
    this.contador50 = 0;
    this.contador25 = 0;
    this.contador10 = 0;
    this.contador5 = 0;
    this.calcularTotal();
  }

async imprimirReporte() {
  const contenidoReporte = document.getElementById('reporteImpresion');
  
  if (!contenidoReporte) return;
  
  // Crear una ventana para imprimir
  const ventanaImpresion = window.open('', '_blank', 'width=800,height=600');
  
  if (!ventanaImpresion) {
    alert('Por favor, permite las ventanas emergentes para imprimir el reporte.');
    return;
  }

  const htmlReport = `
    <!DOCTYPE html>
    <html>
    <head>
      <title>Reporte de Cierre de Caja</title>
      <style>
        body {
          font-family: 'Courier New', monospace;
          padding: 10px;
          max-width: 600px;
          margin: 0 auto;
          font-size: 0.7rem;
          font-weight: 600;
          color: #000000;
        }
        .text-center {
          text-align: center;
        }
        .mb-4 {
          margin-bottom: 8px;
        }
        .mt-2 {
          margin-top: 4px;
        }
        .flex {
          display: flex;
          gap: 4px;
        }
        .justify-between {
          justify-content: space-between;
        }
        .font-bold {
          font-weight: bold;
        }
        @media print {
          body {
            padding: 0 15px;
            margin: 0 auto;
            width: 95%;
            font-size: 0.6rem;
            font-weight: 700;
            color: #000000;
          }
          .flex {
            gap: 2px;
          }
        }
      </style>
    </head>
    <body>
      ${contenidoReporte.innerHTML}
      <script>
        // Función para formatear números con separadores de miles
        function formatNumber(num) {
          return new Intl.NumberFormat('es-CR').format(num);
        }
        
        // Función para reemplazar números en el contenido
        function applyNumberFormatting() {
          const elements = document.querySelectorAll('span');
          elements.forEach(el => {
            const text = el.innerText;
            if (text.startsWith('₡') && !text.includes(',')) {
              const numPart = text.substring(1).trim();
              if (!isNaN(numPart) && numPart !== '') {
                el.innerText = '₡' + formatNumber(parseInt(numPart));
              }
            }
          });
        }

        // Ejecutar cuando el documento esté listo
        document.addEventListener('DOMContentLoaded', function() {
          try {
            // Aplicar formato a los números
            applyNumberFormatting();
            // Imprimir después de formatear
            window.print();
            // Cerrar después de imprimir
            setTimeout(function() {
              window.close();
            }, 1000);
          } catch(e) {
            console.log('Error al procesar:', e);
            window.close();
          }
        });
      </script>
    </body>
    </html>
  `;
  
  // Escribir el contenido y cerrar el documento
  try {
    ventanaImpresion.document.write(htmlReport);
    ventanaImpresion.document.close();

    this.isReportPrinted = true;
    await this.crearCierre(htmlReport);
    this.cerrarModalDespuesDeImprimir();
  } catch (error) {
    console.error('Error al procesar el cierre de caja:', error);
    alert('Ocurrió un error al guardar el cierre. Por favor, intente nuevamente.');
    this.isReportPrinted = false;
  }
}

  // Agregar estos métodos a tu clase
  mostrarVistaPrevia() {
    this.mostrarModal = true;
    this.showDifferenceModal = false; // Cerrar el modal de diferencias
  }

  cerrarModal() {
    if (!this.isReportPrinted) {
      const confirmar = confirm("Si cierra sin imprimir, el cierre de caja no quedará guardado. ¿Desea salir de todas formas?");
      if (confirmar) {
        this.mostrarModal = false;
      }
    } else {
      this.mostrarModal = false;
    }
  }

  cerrarModalDespuesDeImprimir() {
    this.mostrarModal = false;
  }

  async obtenerImpresionPorFecha(cashClosure: string) {
    debugger;
    if (!this.fechaInicial) {
      alert('Por favor, seleccione una fecha para la reimpresión.');
      return;
    }
    const fechaInicialTZ = new Date(this.fechaInicial + 'T00:00:00').toISOString();
    const htmlReport = await this.supabase.getCashClosureByDate(fechaInicialTZ, cashClosure, this.companyId);

    if (!htmlReport) {
      alert('No se encontró el reporte para la fecha seleccionada.');
      return;
    }
    
    // Crear una ventana para imprimir
    const ventanaImpresion = window.open('', '_blank', 'width=800,height=600');
    
    if (!ventanaImpresion) {
      alert('Por favor, permite las ventanas emergentes para imprimir el reporte.');
      return;
    }

    // Escribir el contenido HTML directamente
    ventanaImpresion.document.write(htmlReport[0].hmtlprint);
    ventanaImpresion.document.close();
  }
  
}
