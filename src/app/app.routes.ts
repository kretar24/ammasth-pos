import { Routes } from '@angular/router';
import { AppComponent } from './app.component';
import { DashboardComponent } from './dashboard/dashboard/dashboard.component';
import { LoginComponent } from './login/login.component';
import { FacturaOpcionesComponent } from './facturacion/factura-opciones/factura-opciones.component';
import { NuevaFacturaComponent } from './facturacion/nueva-factura/nueva-factura.component';
import { CierreCajaComponent } from './facturacion/cierre-caja/cierre-caja.component';
import { AuthGuard } from './guard/auth.guard.service';
import { ClientesOpcionesComponent } from './clientes/clientes-opciones/clientes-opciones.component';
import { CrearClienteComponent } from './clientes/crear-cliente/crear-cliente.component';
import { ListaClientesComponent } from './clientes/lista-clientes/lista-clientes.component';
import { InventarioOpcionesComponent } from './inventario/inventario-opciones/inventario-opciones/inventario-opciones.component';
import { CreacionArticuloComponent } from './inventario/creacion-articulo/creacion-articulo.component';
import { InventarioDisponibleComponent } from './inventario/inventario-disponible/inventario-disponible.component';
import { ListaArticulosComponent } from './inventario/lista-articulos/lista-articulos.component';
import { TomaFisicaComponent } from './inventario/toma-fisica/toma-fisica.component';
import { TomaFisicaDetalleComponent } from './inventario/toma-fisica/toma-fisica-detalle/toma-fisica-detalle.component';
import { CuentasCobrarOpcionesComponent } from './cuentas-cobrar/cuentas-cobrar-opciones/cuentas-cobrar-opciones.component';
import { ApartadosPendientesComponent } from './cuentas-cobrar/apartados-pendientes/apartados-pendientes.component';
import { CreditosPendientesComponent } from './cuentas-cobrar/creditos-pendientes/creditos-pendientes.component';
import { ReporteGeneralComponent } from './reportes/reporte-general/reporte-general.component';
import { GastosVariosComponent } from './gastos/gastos-varios/gastos-varios.component';
import { GiftCardsComponent } from './gift-cards/gift-cards.component';


export const routes: Routes = [
    { 
        path: '', component: LoginComponent
    },
    {
      path: 'dashboard',
      component: DashboardComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'facturacion-opciones',
      component: FacturaOpcionesComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'facturacion-opciones/nueva-factura',
      component: NuevaFacturaComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'facturacion-opciones/cierre-cajas',
      component: CierreCajaComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'clientes-opciones',
      component: ClientesOpcionesComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'clientes-opciones/crear-cliente',
      component: CrearClienteComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'clientes-opciones/lista-clientes',
      component: ListaClientesComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'inventario-opciones',
      component: InventarioOpcionesComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'inventario-opciones/creacion-articulo',
      component: CreacionArticuloComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'inventario-opciones/inventario-disponible',
      component: InventarioDisponibleComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'inventario-opciones/lista-articulos',
      component: ListaArticulosComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'inventario-opciones/toma-fisica',
      component: TomaFisicaComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'inventario-opciones/toma-fisica/:stockCountId',
      component: TomaFisicaDetalleComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'cuentas-cobrar-opciones',
      component: CuentasCobrarOpcionesComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'cuentas-cobrar-opciones/apartados-pendientes',
      component: ApartadosPendientesComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'cuentas-cobrar-opciones/creditos-pendientes',
      component: CreditosPendientesComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'reportes-generales',
      component: ReporteGeneralComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'gastos-varios',
      component: GastosVariosComponent,
      canActivate: [AuthGuard]
    },
    {
      path: 'gift-cards',
      component: GiftCardsComponent,
      canActivate: [AuthGuard]
    },
    {
      path: '**',
      redirectTo: ''
    }
  ];
