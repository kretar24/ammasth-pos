export interface StockCountTicketItem {
  itemid: string;
  itemname: string;
  systemquantity: number;
}

function escapeHtml(value: string): string {
  return String(value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  } as any)[c]);
}

export function construirHtmlTicketTomaFisica(categoryName: string, batchNumber: number, items: StockCountTicketItem[]): string {
  const filas = items.map(it => `
    <tr>
      <td>${escapeHtml(it.itemid)}</td>
      <td>${escapeHtml(it.itemname)}</td>
      <td style="text-align:right;">${it.systemquantity}</td>
      <td style="text-align:right;">____</td>
    </tr>`).join('');

  return `<!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <style>
      @page { size: 80mm auto; margin: 0mm; }
      body { font-family: 'Courier New', monospace; width: 74mm; font-size: 12.5px; font-weight: bold; margin: 0; padding: 4px; }
      table { width: 100%; border-collapse: collapse; }
      th, td { padding: 2px 0; }
      .center { text-align: center; }
      .dashed { border-top: 1px dashed #000; margin: 4px 0; }
      @media print { .no-print { display: none; } }
    </style>
  </head>
  <body>
    <div class="center"><strong>TOMA FÍSICA DE INVENTARIO</strong></div>
    <div class="center">Lote #${batchNumber}</div>
    <div class="dashed"></div>
    <div>Categoría: ${escapeHtml(categoryName)}</div>
    <div>Fecha: ${new Date().toLocaleString('es-CR')}</div>
    <div>Orden: Código (asc)</div>
    <div class="dashed"></div>
    <table>
      <thead><tr><th style="text-align:left;">Código</th><th style="text-align:left;">Nombre</th><th>Sist.</th><th>Cont.</th></tr></thead>
      <tbody>${filas}</tbody>
    </table>
    <button onclick="window.print()" class="no-print" style="margin-top:8px;width:100%;padding:6px;font-family:inherit;font-size:12px;">Imprimir</button>
  </body>
  </html>`;
}

export function abrirVentanaTicket(): Window | null {
  const ventana = window.open('', '_blank', 'width=400,height=600');
  if (!ventana) {
    alert('Por favor, permite las ventanas emergentes para imprimir el tiquete de la toma física.');
    return null;
  }
  return ventana;
}

export function escribirTicketTomaFisica(ventana: Window, html: string): void {
  ventana.document.write(html);
  ventana.document.close();
}
