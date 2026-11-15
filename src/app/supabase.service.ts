import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../environments/environment';


@Injectable({
  providedIn: 'root'
})
export class SupabaseService {

  private supabase: SupabaseClient;

  constructor() {
    this.supabase = createClient(
      environment.supabaseUrl,
      environment.supabaseKey
    );
  }

  signIn(email: string, password: string) {
    return this.supabase.auth.signInWithPassword({ email, password });
  }

  getUser() {
    return this.supabase.auth.getUser();
  }

  async getUserId() {
    const { data, error } = await this.getUser()

    if (error) {
      console.error('Error al obtener el usuario:', error.message);
      return null;
    }

    return data.user.email; // Devuelve el objeto de usuario completo
  }

  async signOut() {
    const { error } = await this.supabase.auth.signOut();
    if (error) {
      console.error('Error al cerrar sesión:', error.message);
    }
  }

  async getModulesByUser(userEmail: string) {
    const { data, error } = await this.supabase.rpc('get_general_modules_by_user'); // Nombre de la función almacenada en Supabase

    if (error) {
      console.error('Error al obtener módulos desde la función:', error.message);
      throw error; // Lanza el error para manejarlo en el componente
    }

    return data || [];
  }

  async getFunctionModuleByUser() {
    const { data, error } = await this.supabase.rpc('get_module_function_by_user'); // Nombre de la función almacenada en Supabase

    if (error) {
      console.error('Error al obtener los sub módulos desde la función:', error.message);
      throw error; // Lanza el error para manejarlo en el componente
    }

    return data || [];
  }

  async getModulesAndFunctionsByUser() {
    const { data, error } = await this.supabase.rpc('get_modules_and_functions_by_user');

    if (error) {
      console.error('Error al obtener módulos:', error.message);
      throw error;
    }

    return data || [];
  }

  async getUserCompany (): Promise<number>{
    const { data, error } = await this.supabase.rpc('get_company_by_user')
    if (error) {
      console.error('Error al obtener la compania:', error);
      return 0;
    }
    return data;
  }

  async getUserParams(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_user_params_by_company',
    {
      companyid: companyId
    });
    if (error) {
      console.error('Error al obtener la compania:', error);
      return null;
    }
    return data;
  }

  async getItemTypeByCompany (companyId: number | null) {
    const { data, error } = await this.supabase.rpc('get_itemtype_by_company', {companyid: companyId});
    if (error) {
      console.error('Error al obtener tipo de articulos:', error.message);
      throw error;
    }
    ;

    return data || [];
  }

  async getItemCategoryByCompany (companyId: number | null) {
    const { data, error } = await this.supabase.rpc('get_item_category_by_company', 
      {
        companyid: companyId
      });

    if (error) {
      console.error('Error al obtener tipo de articulos:', error.message);
      throw error;
    }
    ;

    return data || [];
  }

  async createItemByCompany(data: any) {
    const { data: response, error } = await this.supabase.rpc('create_item', data);
    if (error) throw error;
    return error;
  }

  async updateItemByCompany(itemobject: any) {
    const { data, error } = await this.supabase.rpc('edit_item_by_company', 
      {
        itemid: itemobject.id, 
        itemname: itemobject.nombre, 
        itemdescription: itemobject.descripcion, 
        itemimage: itemobject.imagen, 
        itemtypeid: itemobject.tipoarticulo, 
        active: itemobject.active, 
        isitemmanufactured: itemobject.esfabricado, 
        companyid: itemobject.companyid, 
        newitemid: itemobject.newitemid, 
        isitemforsale: itemobject.isitemforsale,
        vendorid: itemobject.vendorid,
        itemcategoryid: itemobject.itemcategoryid
      });
    if (error) {
      console.error('Error al actualizar el articulo:', error.message);
      throw error;
    }
    return data;
  }

  async updateItemPOSByCompany(itemId: string, itemName: string, itemDescription: string, price: number, itemCategoryId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('edit_item_pos_by_company', 
      {
        itemid: itemId,
        itemname: itemName, 
        itemdescription: itemDescription, 
        companyid: companyId, 
        price: price,
        itemcategoryid: itemCategoryId
      });
    if (error) {
      console.error('Error al actualizar el articulo:', error.message);
      throw error;
    }
    return data;
  }

  async uploadImage(filePath: string, file: File): Promise<string> {
    const { data, error } = await this.supabase.storage
      .from(environment.BUCKET_ITEM_IMAGES)
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
      });

    if (error) {
      throw error;
    }

    return data?.path || '';
  }

  async deleteImage(filePath: string): Promise<string> {
    const { data, error } = await this.supabase.storage
      .from(environment.BUCKET_ITEM_IMAGES)
      .remove([filePath]);
    if (error) {
      throw error;
    }
    return filePath;
  }


  async getPublicUrl(filePath: string): Promise<string> {
    const { data } = this.supabase.storage.from(environment.BUCKET_ITEM_IMAGES).getPublicUrl(filePath);
    return data.publicUrl || '';
  }

  async getItemsByCompany (companyId: number) {
    const { data, error } = await this.supabase.rpc('get_items_by_company', {companyid: companyId});

    if (error) {
      console.error('Error al obtener los articulos:', error.message);
      throw error;
    }
    debugger;
    return data;
  }

  async getItemsPOSByCompany (companyId: number) {
    const { data, error } = await this.supabase.rpc('get_items_pos_by_company', {companyid: companyId});

    if (error) {
      console.error('Error al obtener los articulos:', error.message);
      throw error;
    }
    debugger;
    return data;
  }

  async getItemsWithPriceByCompany (currencyId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_all_item_with_price_by_company', {currencyid: currencyId, companyid: companyId});

    if (error) {
      console.error('Error al obtener los articulos:', error.message);
      throw error;
    }
    return data;
  }

  async getItemsWithPriceAndInventoryByCompany (currencyId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_all_item_with_price_and_inventory_by_company', {currencyid: currencyId, companyid: companyId});

    if (error) {
      console.error('Error al obtener los articulos:', error.message);
      throw error;
    }
    return data;
  }

  async getWarehouseByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_warehouse_by_company', {companyid: companyId});

    if (error) {
      console.error('Error al obtener los almacenes:', error.message);
      throw error;
    }
    return data;
  }

  async deleteWarehouseByCompany(warehouseId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('delete_warehouse_by_company', {warehouseid: warehouseId, companyid: companyId});

    if (error) {
      console.error('Error al elminar el almacen:', error.message);
      throw error;
    }
    return data;
  }

  async deleteLocationByCompany(locationId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('delete_location_by_company', {locationdi: locationId, companyid: companyId});

    if (error) {
      console.error('Error al elminar la ubicacion:', error.message);
      throw error;
    }
    return data;
  }

  async deleteShelfByCompany(shelfId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('delete_shelf_by_company', {shelfid: shelfId, companyid: companyId});

    if (error) {
      console.error('Error al elminar el estante:', error.message);
      throw error;
    }
    return data;
  }

  async getLocationByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_location_by_company', {companyid: companyId});

    if (error) {
      console.error('Error al obtener los almacenes:', error.message);
      throw error;
    }
    return data;
  }

  async getShelfByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_shelf_by_company', {companyid: companyId});

    if (error) {
      console.error('Error al obtener los almacenes:', error.message);
      throw error;
    }
    return data;
  }

  async getInventoryByCompany (companyId: number) {
    const { data, error } = await this.supabase.rpc('get_inventory_by_company', {companyid: companyId});

    if (error) {
      console.error('Error al obtener los almacenes:', error.message);
      throw error;
    }
    return data;
  }

  async getInventoryWithPriceByCompany (companyId: number) {
    const { data, error } = await this.supabase.rpc('get_inventory_with_price_by_company', {companyid: companyId});

    if (error) {
      console.error('Error al obtener los almacenes:', error.message);
      throw error;
    }
    return data;
  }

  async getInventoryByItemAndDimensionByCompany (itemId: string, dimensionId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_inventory_by_item_and_dimension_by_company', 
      {
        itemid: itemId,
        dimensionid: dimensionId,
        companyid: companyId
      });

    if (error) {
      console.error('Error al obtener las transacciones:', error.message);
      throw error;
    }
    return data;
  }

  async getConfigInventoryByCompany (companyId: number) {
    const { data, error } = await this.supabase.rpc('get_config_inventory_by_company', {companyid: companyId});

    if (error) {
      console.error('Error al obtener los almacenes:', error.message);
      throw error;
    }
    return data;
  }

  async getInventoryByLOMByCompany (itemId: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_inventory_by_lom_by_company', {itemidref: itemId, companyid: companyId});

    if (error) {
      console.error('Error al obtener los almacenes:', error.message);
      throw error;
    }
    return data;
  }

  async getOpenStockCountByCategory(companyId: number, itemCategoryId: number) {
    const { data, error } = await this.supabase.rpc('get_open_stock_count_by_category',
      { companyid: companyId, itemcategoryid: itemCategoryId });
    if (error) {
      console.error('Error al consultar la toma física abierta:', error.message);
      throw error;
    }
    return data || [];
  }

  async createStockCount(companyId: number, itemCategoryId: number, openedByEmail: string) {
    const { data, error } = await this.supabase.rpc('create_stock_count',
      { companyid: companyId, itemcategoryid: itemCategoryId, openedbyemail: openedByEmail });
    if (error) {
      console.error('Error al crear la toma física:', error.message);
      throw error;
    }
    return data;
  }

  async getStockCountsByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_stock_counts_by_company', { companyid: companyId });
    if (error) {
      console.error('Error al obtener el historial de tomas físicas:', error.message);
      throw error;
    }
    return data || [];
  }

  async getItemsForStockCountBatch(companyId: number, itemCategoryId: number, stockCountId: number,
    warehouseName: string, locationName: string, shelfName: string, maxItems: number) {
    const { data, error } = await this.supabase.rpc('get_items_for_stock_count_batch',
      {
        companyid: companyId, itemcategoryid: itemCategoryId, stockcountid: stockCountId,
        warehousename: warehouseName, locationname: locationName, shelfname: shelfName, maxitems: maxItems
      });
    if (error) {
      console.error('Error al obtener los artículos para el lote:', error.message);
      throw error;
    }
    return data || [];
  }

  async createStockCountBatch(stockCountId: number, requestedQuantity: number, createdByEmail: string,
    itemIds: string[], systemQuantities: number[]) {
    const { data, error } = await this.supabase.rpc('create_stock_count_batch',
      {
        stockcountid: stockCountId, requestedquantity: requestedQuantity, createdbyemail: createdByEmail,
        itemids: itemIds, systemquantities: systemQuantities
      });
    if (error) {
      console.error('Error al crear el lote de conteo:', error.message);
      throw error;
    }
    return data;
  }

  async getStockCountBatches(stockCountId: number) {
    const { data, error } = await this.supabase.rpc('get_stock_count_batches', { stockcountid: stockCountId });
    if (error) {
      console.error('Error al obtener los lotes de la toma física:', error.message);
      throw error;
    }
    return data || [];
  }

  async saveStockCountBatch(stockCountBatchId: number, warehouseName: string, locationName: string, shelfName: string,
    itemIds: string[], countedQuantities: number[]) {
    const { error } = await this.supabase.rpc('save_stock_count_batch',
      {
        stockcountbatchid: stockCountBatchId, warehousename: warehouseName, locationname: locationName, shelfname: shelfName,
        itemids: itemIds, countedquantities: countedQuantities
      });
    if (error) {
      console.error('Error al guardar el conteo del lote:', error.message);
      throw error;
    }
  }

  async getStockCountBatchDetail(stockCountBatchId: number) {
    const { data, error } = await this.supabase.rpc('get_stock_count_batch_detail', { stockcountbatchid: stockCountBatchId });
    if (error) {
      console.error('Error al obtener el detalle del lote:', error.message);
      throw error;
    }
    return data || [];
  }

  async closeStockCount(stockCountId: number, closedByEmail: string) {
    const { error } = await this.supabase.rpc('close_stock_count', { stockcountid: stockCountId, closedbyemail: closedByEmail });
    if (error) {
      console.error('Error al cerrar la toma física:', error.message);
      throw error;
    }
  }

  async createItemMovement (itemId: string, warehousename: string, locationname: string, shelfname: string, quantity: number, companyId: number, notes: string = '') {
    const { data, error } = await this.supabase.rpc('move_item_without_origin', {
                                                        itemid: itemId,
                                                        warehousedestiny: warehousename,
                                                        locationdestiny: locationname,
                                                        shelfdestiny: shelfname,
                                                        quantity: quantity,
                                                        companyid: companyId,
                                                        notes: notes
                                                      });

    if (error) {
      console.error('Error al obtener los almacenes:', error.message);
      throw error;
    }
    return data;
  }

  async createItemMovementWithoutDestiny (itemId: string, warehousename: string, locationname: string, shelfname: string, quantity: number, companyId: number, notes: string = '') {
    const { data, error } = await this.supabase.rpc('move_item_without_destiny', {
                                                        itemid: itemId, 
                                                        warehousedestiny: warehousename, 
                                                        locationdestiny: locationname, 
                                                        shelfdestiny: shelfname, 
                                                        quantity: quantity,
                                                        companyid: companyId,
                                                        notes: notes
                                                      });
  
    if (error) {
      console.error('Error al obtener los almacenes:', error.message);
      throw error;
    }
    return data;
  }

  /**
   * Da salida del inventario APARTADO a las líneas de un apartado ya saldado.
   * El RPC no lanza error cuando la dimensión no existe (devuelve un texto), por eso
   * se valida el resultado de cada línea y se lanza un error si alguna no se movió.
   */
  async releaseApartadoStock (lines: any[], warehousename: string, locationname: string, shelfname: string, companyId: number) {
    const failed: string[] = [];
    for (const line of lines || []) {
      const result = await this.createItemMovementWithoutDestiny(line.itemid, warehousename, locationname, shelfname, line.quantity, companyId, 'Salida de Apartado');
      if (result !== 'Se crea el movimiento') {
        failed.push(`${line.itemid}: ${result ?? 'sin respuesta'}`);
      }
    }
    if (failed.length > 0) {
      throw new Error('No se pudo dar salida a las líneas del apartado -> ' + failed.join(' | '));
    }
  }

  /** true si el monto pendiente queda en cero (tolerancia por decimales de punto flotante). */
  isSettled (pendingAmount: number, paidAmount: number): boolean {
    return Math.abs((pendingAmount || 0) - (paidAmount || 0)) < 0.005;
  }

  async createItemMovementWithOrigin (itemId: string, warehousenameorigin: string, locationnameorigin: string, shelfnameorigin: string, warehousename: string, locationname: string, shelfname: string, quantity: number, companyId: number, notes: string = '') {
    const { data, error } = await this.supabase.rpc('move_item_with_origin_and_destiny', {
                                                        itemid: itemId,
                                                        warehouseorigin: warehousenameorigin,
                                                        locationorigin: locationnameorigin,
                                                        shelforigin: shelfnameorigin,
                                                        warehousedestiny: warehousename,
                                                        locationdestiny: locationname,
                                                        shelfdestiny: shelfname,
                                                        quantity: quantity,
                                                        companyid: companyId,
                                                        notes: notes
                                                      });

    if (error) {
      console.error('Error al obtener los almacenes:', error.message);
      throw error;
    }
    return data;
  }

  

  async checkInventAvailable (itemId: string, warehousename: string, locationname: string, shelfname: string, quantity: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('check_inventory_available', {
                                                        itemid: itemId,
                                                        warehousedestiny: warehousename,
                                                        locationdestiny: locationname,
                                                        shelfdestiny: shelfname,
                                                        quantity: quantity,
                                                        companyid: companyId
                                                      });

    if (error) {
      console.error('Error al obtener los almacenes:', error.message);
      throw error;
    }
    return data;
  }

  async checkInventCombinationByCompany (warehousename: string, locationname: string, shelfname: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('check_dimension_combination_available', {
                                                        warehouse: warehousename,
                                                        location: locationname,
                                                        shelf: shelfname,
                                                        companyid: companyId
                                                      });

    if (error) {
      console.error('Error al obtener los almacenes:', error.message);
      throw error;
    }
    return data;
  }

  async getItemsConfigByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_items_config_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener los articulos configurados:', error.message);
      throw error;
    }
    return data;
  }

  async getItemsStockByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_stock_item_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener los articulos configurados:', error.message);
      throw error;
    }
    return data;
  }

  async loadCustomer(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_customers_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener los clientes:', error.message);
      throw error;
    }
    return data;
  }

  async loadCustomerWithCredit(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_customers_with_credit_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener los clientes:', error.message);
      throw error;
    }
    return data;
  }

  async updateCustomer(customerId: number, customerName: string, customerType: number, taxId: number, currencyId: number, phoneNumber: string, Email: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('update_customer_by_company', 
      {
        customerid: customerId,
        customername: customerName,
        customertype: customerType,
        taxid: taxId,
        currencyid: currencyId,
        phone: phoneNumber,
        email: Email,
        companyid: companyId
      });
      
    if (error) {
      console.error('Error al actualizar el cliente:', error.message);
      throw error;
    }
    return data;
  }

  async updateCustomerPOS(customerId: number, customerName: string, customerType: number, phoneNumber: string, Email: string, creditLimit: number, creditDays: number, direccion: string, cedula: string, companyId: number) {
    debugger;
    const { data, error } = await this.supabase.rpc('update_customer_pos_by_company', 
      {
        customerid: customerId,
        customername: customerName,
        customertype: customerType,
        cedula: cedula,
        direccion: direccion,
        creditlimit: creditLimit,
        creditdays: creditDays,
        phone: phoneNumber,
        email: Email,
        companyid: companyId
      });
      
    if (error) {
      console.error('Error al actualizar el cliente:', error.message);
      throw error;
    }
    return data;
  }

  async loadVendor(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_vendor_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener los proveedores:', error.message);
      throw error;
    }
    return data;
  }

  async loadVendorType(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_vendor_type_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener los tipos de proveedores:', error.message);
      throw error;
    }
    return data;
  }

  async saveVendor (custName: string, custTypeId: number, currencyId: number, phone: string, email: string,companyId: number) {
    const { data, error } = await this.supabase.rpc('save_vendor_by_company', {
                                                      vendname: custName,
                                                      vendortypeid: custTypeId,
                                                      phone: phone,
                                                      email: email,
                                                      currencyid: currencyId,
                                                      companyid: companyId
                                                    });
    if (error) {
      console.error('Error al obtener guardar el proveedor:', error.message);
      throw error;
    }
    return data;
  }

  async loadCustomerType(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_customer_type_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener los tipos de cliente:', error.message);
      throw error;
    }
    return data;
  }

  async loadTax(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_tax_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener los impuestos:', error.message);
      throw error;
    }
    return data;
  }

  async loadCurrency(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_currency_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener las monedas:', error.message);
      throw error;
    }
    return data;
  }

  async saveCustomer (custName: string, custTypeId: number, taxId: number, currencyId: number, phone: string, email: string,companyId: number) {
    const { data, error } = await this.supabase.rpc('save_customer_by_company', {
                                                      custname: custName,
                                                      customertypeid: custTypeId,
                                                      taxid: taxId,
                                                      phone: phone,
                                                      email: email,
                                                      currencyid: currencyId,
                                                      companyid: companyId
                                                    });
    if (error) {
      console.error('Error al guardar el cliente:', error.message);
      throw error;
    }
    return data;
  }

  async saveCustomerWithCredit (custName: string, 
                                custTypeId: number, 
                                taxId: number, 
                                currencyId: number, 
                                phone: string, 
                                email: string, 
                                address: string,
                                creditLimit: number, 
                                creditLimitDays: number, 
                                cedula: string, 
                                companyId: number) {
    const { data, error } = await this.supabase.rpc('save_customer_with_credit_by_company', {
                                                      custname: custName,
                                                      customertypeid: custTypeId,
                                                      taxid: taxId,
                                                      phone: phone,
                                                      email: email,
                                                      address: address,
                                                      currencyid: currencyId,
                                                      creditlimitid: creditLimit,
                                                      creditlimitdays: creditLimitDays,
                                                      cedula: cedula,
                                                      companyid: companyId
                                                    });
    if (error) {
      console.error('Error al guardar el cliente:', error.message);
      throw error;
    }
    return data;
  }

  async getLomList(companyId: number) {
    const { data, error } =  await this.supabase.rpc('get_lom_by_company', { companyid: companyId});

    if (error) {
      console.error('Error al obtener los articulos configurados:', error.message);
      throw error;
    }
    return data;
  }

  async getArticuloDetalles(lomId: number, companyId: number) {
    const { data, error } =  await this.supabase.rpc('get_lom_items_by_company', { lomid: lomId, companyid: companyId});

    if (error) {
      console.error('Error al obtener la lista de los articulos configurados:', error.message);
      throw error;
    }
    return data;
  }

  async addArticulo(itemId: string, companyId: number) {
    const { data, error } =  await this.supabase.rpc('create_lom_by_company', { itemid: itemId, companyid: companyId});

    if (error) {
      console.error('Error al guardar la LOM:', error.message);
      throw error;
    }
    return data;
  }

  async saveLOMDetail (LOMId: number, LOMDetail: any, companyId: number) {
    const { data, error } =  await this.supabase.rpc('create_lom_detail_by_company',
                                                    {
                                                      lomid: LOMId,
                                                      itemid: LOMDetail.itemid,
                                                      quantity: LOMDetail.quantity,
                                                      companyid: companyId
                                                    });

    if (error) {
      console.error('Error al guardar la LOM:', error.message);
      throw error;
    }
    return data;
  }

  async saveItemPriceByCompany (itemId: string, itemPrice: number, currencyId: number, installatioPrice: number, companyId: number) {
    const { data, error } =  await this.supabase.rpc('save_item_price_by_company',
      {
        itemid: itemId,
        price: itemPrice,
        currencyid: currencyId,
        installationprice: installatioPrice,
        companyid: companyId
      });

    if (error) {
      console.error('Error al guardar el precio:', error.message);
      throw error;
    }
    return data;
  }

  async editItemPriceByCompany (itemPriceId: number, itemPrice: number, installationPrice: number, currencyId: number, companyId: number) {
    const { data, error } =  await this.supabase.rpc('edit_item_price_by_company',
      {
        itempriceid: itemPriceId,
        price: itemPrice,
        installationprice: installationPrice,
        currencyid: currencyId,
        companyid: companyId
      });

    if (error) {
      console.error('Error al guardar el precio:', error.message);
      throw error;
    }
    return data;
  }

  async updateLOMDetail (LOMDetail: any) {
    const { data, error } =  await this.supabase.rpc('update_lom_detail_by_company',
                                                    {
                                                      lomdetailid: LOMDetail.lomdetailid,
                                                      itemid: LOMDetail.itemid,
                                                      quantity: LOMDetail.quantity
                                                    });

    if (error) {
      console.error('Error al guardar la LOM:', error.message);
      throw error;
    }
    return data;
  }

  async updateLOM (LOM: any) {
    const { data, error } =  await this.supabase.rpc('update_lom_by_company',
      {
        lomid: LOM.lomid,
        active: LOM.active,
      });

      if (error) {
      console.error('Error al guardar la LOM:', error.message);
      throw error;
      }
      return data;
  }

  async updateArticuloDetalle(detalle: any) {
    return await this.supabase.from('LOMDetail').update(detalle).eq('codigo', detalle.codigo);
  }

  async deleteLOMDetail(LOMDetailId: number) {
    const { data, error } =  await this.supabase.rpc('delete_lom_detail_by_company',
      {
        lomdetailid: LOMDetailId,
      });

    if (error) {
      console.error('Error al eliminar la LOM Detail: ', error.message);
      throw error;
    }
    return data;
  }

  async saveWarehouse (warehouseName: string, companyId: number) {
    const { data, error } =  await this.supabase.rpc('save_warehouse_by_company',
      {
        warehousename: warehouseName,
        companyid: companyId
      });

    if (error) {
      console.error('Error al guardar el almacen: ', error.message);
      throw error;
    }
    return data;
  }

  async saveLocation (warehouseId: number, locationName: string, companyId: number) {
    const { data, error } =  await this.supabase.rpc('save_location_by_company',
      {
        warehouseid: warehouseId,
        locationame: locationName,
        companyid: companyId
      });

    if (error) {
      console.error('Error al guardar el almacen: ', error.message);
      throw error;
    }
    return data;
  }

  async saveShelf (warehouseId: number, locationId: number, shelfName: string, companyId: number) {
    const { data, error } =  await this.supabase.rpc('save_shelf_by_company',
      {
        warehouseid: warehouseId,
        locationid: locationId,
        shelfname: shelfName,
        companyid: companyId
      });

    if (error) {
      console.error('Error al guardar el almacen: ', error.message);
      throw error;
    }
    return data;
  }

  async saveQuotationHeader (quotationStatus: number, description: string, customerId: number, salesAmount: number, discountAmount: number, taxAmount: number, freightAmount: number, totalAmount: number, companyId: number) {
    const { data, error } =  await this.supabase.rpc('save_quotation_header_by_company',
      {
        quotationstatus: quotationStatus,
        description: description,
        customerid: customerId,
        salesamount: salesAmount,
        discountamount: discountAmount,
        taxamount: taxAmount,
        freightamount: freightAmount,
        totalamount: totalAmount,
        companyid: companyId
      });

    if (error) {
      console.error('Error al guardar el almacen: ', error.message);
      throw error;
    }
    return data;
  }

  async updateQuotationHeader (quotationId: number, description: string, customerId: number, salesAmount: number, discountAmount: number, taxAmount: number, freightAmount: number, totalAmount: number, companyId: number) {
    const { data, error } =  await this.supabase.rpc('update_quotation_header_by_company',
      {
        quotationid: quotationId,
        description: description,
        customerid: customerId,
        salesamount: salesAmount,
        discountamount: discountAmount,
        taxamount: taxAmount,
        freightamount: freightAmount,
        totalamount: totalAmount,
        companyid: companyId
      });

    if (error) {
      console.error('Error al guardar el almacen: ', error.message);
      throw error;
    }
    return data;
  }

  async saveQuotationLines (quotationId: number, companyId: number, quontationLines: any[]) {
    const { data, error } =  await this.supabase.rpc('save_quotation_line_by_company',
      {
        quotationid: quotationId,
        companyid: companyId,
        quotline: quontationLines
      });

    if (error) {
      console.error('Error al guardar las lineas de la cotizacion: ', error.message);
      throw error;
    }
    return data;
  }

  async updateQuotationStatus (quotationId: number, companyId: number, status: number) {
    const { data, error } =  await this.supabase.rpc('update_quotation_status_by_company',
      {
        quotationid: quotationId,
        companyid: companyId,
        status: status
      });

    if (error) {
      console.error('Error al actualizar el estado de la cotizacion: ', error.message);
      throw error;
    }
    return data;
  }

  async updatePurchaseStatus (purchaseId: number, companyId: number, status: number) {
    const { data, error } =  await this.supabase.rpc('update_purchase_status',
      {
        purchaseid: purchaseId,
        companyid: companyId,
        importstatus: status
      });

    if (error) {
      console.error('Error al actualizar el estado del pedido de compra: ', error.message);
      throw error;
    }
    return data;
  }

  async updatePurchaseDetailStatus (purchaseId: number, companyId: number, status: number) {
    const { data, error } =  await this.supabase.rpc('update_purchase_detail_status',
      {
        purchasedetailid: purchaseId,
        companyid: companyId,
        importstatus: status
      });

    if (error) {
      console.error('Error al actualizar el estado del pedido de compra: ', error.message);
      throw error;
    }
    return data;
  }

  async loadPriceListByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_price_list_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener la lista de precio:', error.message);
      throw error;
    }
    return data;
  }

  async loadCostListByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_cost_list_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener la lista de precio:', error.message);
      throw error;
    }
    return data;
  }

  async updateCostPriceByCompany(itemCostId: number, itemCostPrice: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('update_item_cost_by_company', 
      {
        itemcostid: itemCostId,
        itemcostprice: itemCostPrice, 
        companyid: companyId
      });
    if (error) {
      console.error('Error al actualizar el precio de costo:', error.message);
      throw error;
    }
    return data;
  }

  async addCostPriceHistoryByCompany(itemId: number, itemCostPrice: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('insert_item_cost_history_by_company', 
      {
        itemid: itemId,
        itemcostprice: itemCostPrice, 
        companyid: companyId
      });
    if (error) {
      console.error('Error al actualizar el precio de costo:', error.message);
      throw error;
    }
    return data;
  }

  async loadCostPriceHistoryByCompany(itemId: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_cost_by_item_by_company', 
      {
        itemid: itemId,
        companyid: companyId
      });
    if (error) {
      console.error('Error al actualizar el precio de costo:', error.message);
      throw error;
    }
    return data;
  }

  async loadCostPriceByItemByCompany(itemId: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_cost_amount_by_item_by_company', 
      {
        itemid: itemId,
        companyid: companyId
      });
    if (error) {
      console.error('Error al actualizar el precio de costo:', error.message);
      throw error;
    }
    return data;
  }

  async loadConfirmedQuotationsByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_confirmed_quotations_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener las cotizaciones confirmadas:', error.message);
      throw error;
    }
    return data;
  }

  async loadQuotationsByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_quotations_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener las cotizaciones confirmadas:', error.message);
      throw error;
    }
    return data;
  }

  async loadQuotationsByStatusByCompany(companyId: number, statusId: number) {
    const { data, error } = await this.supabase.rpc('get_quotations_by_status_by_company', 
      { 
        companyid: companyId,
        status: statusId
      });
    if (error) {
      console.error('Error al obtener las cotizaciones confirmadas:', error.message);
      throw error;
    }
    return data;
  }

  async deleteQuotationLinesByCompany(quotationId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('delete_quotation_lines_by_company', 
      { 
        quotationid: quotationId,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las cotizaciones confirmadas:', error.message);
      throw error;
    }
    return data;
  }

  async loadPackingListByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_packing_list_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener las cotizaciones confirmadas:', error.message);
      throw error;
    }
    return data;
  }

  async loadQuotationDetailByCompany(quotationid: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_quotation_lines_by_company',
      {
        quotationid: quotationid,
        companyid: companyId
      });

    if (error) {
      console.error('Error al obtener las lineas de cotizacion:', error.message);
      throw error;
    }
    return data;
  }

  async loadQuotationDetailWithPendingByCompany(quotationid: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_quotation_lines_with_pending_by_company',
      {
        quotationid: quotationid,
        companyid: companyId
      });

    if (error) {
      console.error('Error al obtener las lineas de cotizacion:', error.message);
      throw error;
    }
    return data;
  }

  async loadQuotationLinesWithLOM(packingId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_items_with_lom_and_details',
      {
        packingid: packingId,
        companyid: companyId
      });

    if (error) {
      console.error('Error al obtener las lineas de cotizacion:', error.message);
      throw error;
    }
    return data;
  }

  async loadPurchaseLinesWithLOM(purchaseId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_items_with_lom_and_details_for_purchase',
      {
        purchid: purchaseId,
        companyid: companyId
      });

    if (error) {
      console.error('Error al obtener las lineas de cotizacion:', error.message);
      throw error;
    }
    return data;
  }

  async getAvailableLOM(lomId: number) {
    const { data, error } = await this.supabase.rpc('get_available_lom_count',
      {
        lomid: lomId
      });

    if (error) {
      console.error('Error al obtener el total:', error.message);
      throw error;
    }
    return data;
  }

  async getStockAvailable(itemId: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_stock_inventory',
      {
        itemid: itemId,
        companyid: companyId
      });

    if (error) {
      console.error('Error al obtener el total:', error.message);
      throw error;
    }
    return data;
  }

  async getStockAvailableByDimensionsByCompany(itemId: string, warehouseName: string, locationName: string, shelfName: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_avail_qty_for_item_and_dimensions_by_company',
      {
        itemid: itemId,
        warehouse: warehouseName,
        location: locationName,
        shelf: shelfName,
        companyid: companyId
      });

    if (error) {
      console.error('Error al obtener el total:', error.message);
      throw error;
    }
    return data;
  }

  async getAllStockAvailableByDimensionsByCompany(itemId: string, warehouseName: string, locationName: string, shelfName: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_avail_data_for_item_and_dimensions_by_company',
      {
        itemid: itemId,
        warehouse: warehouseName,
        location: locationName,
        shelf: shelfName,
        companyid: companyId
      });

    if (error) {
      console.error('Error al obtener el total:', error.message);
      throw error;
    }
    return data;
  }

  async getItemSalesPriceByCompany(itemId: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_item_sales_price_inventory',
      {
        itemid: itemId,
        companyid: companyId
      });

    if (error) {
      console.error('Error al obtener el total:', error.message);
      throw error;
    }
    return data;
  }

  async getItemCostPriceByCompany(itemId: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_item_cost_price_inventory',
      {
        itemid: itemId,
        companyid: companyId
      });

    if (error) {
      console.error('Error al obtener el total:', error.message);
      throw error;
    }
    return data;
  }

  async saveItemCostPriceByCompany(itemId: string, costPrice: number, purchaseDetailIdNumber: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('save_item_cost_by_company',
      {
        itemid: itemId,
        costprice: costPrice,
        currencyid: 1,
        purchasedetailid: purchaseDetailIdNumber,
        companyid: companyId
      });

    if (error) {
      console.error('Error al guardar el costo:', error.message);
      throw error;
    }
    return data;
  }

  async createPackingList(quotationid: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('create_packing_by_company',
      {
        quotationid: quotationid,
        companyid: companyId
      });

    if (error) {
      console.error('Error al obtener las lineas de cotizacion:', error.message);
      throw error;
    }
    return data;
  }

  async createPackingListDetail(packingid: number, quotationlineid: number, qtyToPack: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('create_packing_detail_by_company',
      {
        packingid: packingid,
        quotationdetailid: quotationlineid,
        qtytopack: qtyToPack,
        companyid: companyId
      });

    if (error) {
      console.error('Error al crear la linea de alisto:', error.message);
      throw error;
    }
    return data;
  }
  async updatePackingAndPending(packingid: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('update_pending_quotation',
      {
        packingid: packingid,
        companyid: companyId
      });

    if (error) {
      console.error('Error al crear la linea de alisto:', error.message);
      throw error;
    }
    return data;
  }

  async createPurchHeader(description: string, vendorid: number, purchAmount: number, foreignFreightAmount: number, fiscalWarehouseAmount: number, taxAmount: number, localFreightAmount: number, importStatusId: number, companyId: number, 
    shippingExpenses: number,
    emptyWithdrawal: number,
    customsAgency: number,
    others: number
  ) {

    const { data, error } = await this.supabase.rpc('save_purch_header_by_company',
      {
        description: description,
        vendorid: vendorid,
        purchamount: purchAmount,
        foreignfreightamount: foreignFreightAmount,
        fiscalwarehouseamount: fiscalWarehouseAmount,
        taxamount: taxAmount,
        localfreightamount: localFreightAmount,
        importstatusid: importStatusId,
        shippingexpenses: shippingExpenses,
        emptywithdrawal: emptyWithdrawal,
        customsagency: customsAgency,
        others: others,
        companyid: companyId,
      });

    if (error) {
      console.error('Error al crear la cabecera de pedido de compra: ', error.message);
      throw error;
    }
    return data;

  }

  async createPurchDetail(purchId: number, itemId: string, quantity: number, unitPrice: number, totalAmount: number, utility: number, setCostAmount: boolean, weightedpercentage: number, utilityPercentage:number, companyId: number) {
    debugger;
    const { data, error } = await this.supabase.rpc('save_purch_line_by_company',
      {
        purchid: purchId,
        itemid: itemId,
        quantity: quantity,
        unitprice: unitPrice,
        purchamount: totalAmount,
        utility: utility,
        setcostamount: setCostAmount,
        weightedpercentage: weightedpercentage,
        utilitypercentage: utilityPercentage,
        companyid: companyId
      });

    if (error) {
      console.error('Error al crear el detalle de pedido de compra: ', error.message);
      throw error;
    }
    return data;
  }

  async getPackingPendingByLineByCompany(quotationDetailId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_packing_line_in_process',
      {
        quotationdetailid: quotationDetailId,
        companyid: companyId
      });

    if (error) {
      console.error('Error al obtener el total:', error.message);
      throw error;
    }
    return data;
  }

  async getPurchaseByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_purchases_by_company', { companyid: companyId});
    if (error) {
      console.error('Error al obtener las compras:', error.message);
      throw error;
    }
    return data;
  }

  async getPurchaseDetailByCompany(purchaseId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_purchase_detail_by_company', 
      { 
        purchaseid: purchaseId,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las compras:', error.message);
      throw error;
    }
    return data;
  }

  async updatePurchaseExpenses(purchaseId: number, 
    foreignFreightAmount: number, 
    taxAmount: number, 
    localFreightAmount: number, 
    fiscalWarehouseAmount: number, 
    shippingExpenses: number, 
    emptyWithdrawal: number, 
    customsAgency: number, 
    others: number,
    companyId: number
  ) {
    const { data, error } = await this.supabase.rpc('update_purchase_expenses', 
      { 
        purchaseid: purchaseId,
        foreignfreightamount: foreignFreightAmount,
        taxamount: taxAmount,
        localfreightamount: localFreightAmount,
        fiscalwarehouseamount: fiscalWarehouseAmount,
        shippingexpenses: shippingExpenses,
        emptywithdrawal: emptyWithdrawal,
        customsagency: customsAgency,
        others: others,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las compras:', error.message);
      throw error;
    }
    return data;
  }

  async getContactInfoRequetsByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_cust_info_request_list_by_company', 
      { 
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las compras:', error.message);
      throw error;
    }
    return data;
  }

  async updateContactInfoRequetByCompany(contactInforId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('update_contact_info_status_by_company', 
      { 
        contactinfoid: contactInforId,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las compras:', error.message);
      throw error;
    }
    return data;
  }

  async updateQuotationDetailByCompany(detail: string, quotationId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('update_quotation_detail_by_company', 
      { 
        detail: detail,
        quotationid: quotationId,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las compras:', error.message);
      throw error;
    }
    return data;
  }

  async iventoryPriceAndCostByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_item_cost_and_price_by_category_by_company', 
      { 
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las compras:', error.message);
      throw error;
    }
    return data;
  }

  async createInvoiceByCompany(customerId: number, subtotal: number, discount: number, tax: number, total: number, invoiceType: string, pendingAmount: number, invoiceConsecutive: string, paymenType: string, companyId: number, docType: string, dueDate: string) {
    const { data, error } = await this.supabase.rpc('create_invoice_by_company', 
      {
        customerid: customerId, 
        subtotal: subtotal, 
        discount: discount, 
        tax: tax, 
        total: total, 
        invoicetype: invoiceType, 
        pendingamount: pendingAmount, 
        invoiceconsecutive: invoiceConsecutive, 
        paymenttype: paymenType,
        companyid: companyId,
        doctype: docType,
        duedate: dueDate
      });
    if (error) {
      console.error('Error al guardar la factura:', error.message);
      throw error;
    }
    return data;
  }

  async createInvoiceDetailByCompany(invoiceId: number, salesPrice: number, taxAmount: number, discount: number, lineAmount: number, quantity: number, itemId: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('create_invoice_detail_by_company', 
      {
        invoiceid: invoiceId, 
        salesprice: salesPrice, 
        taxamount: taxAmount, 
        discount: discount, 
        lineamount: lineAmount, 
        quantity: quantity, 
        itemid: itemId, 
        companyid: companyId
      });
    if (error) {
      console.error('Error al guardar las lineas de la factura:', error.message);
      throw error;
    }
    return data;
  }

  async createInvoiceWithDetailsByCompany(
    customerId: number,
    subtotal: number,
    discount: number,
    tax: number,
    total: number,
    invoiceType: string,
    pendingAmount: number,
    companyId: number,
    paymentType: string,
    docType: string,
    dueDate: string,
    lines: Array<{ salesprice: number; taxamount: number; discount: number; lineamount: number; quantity: number; itemid: string }>
  ): Promise<{ invoice_id: number; invoice_consecutive: string }> {
    // Guarda cabecera + CustTrans + líneas en una sola transacción. El consecutivo se
    // genera dentro del RPC (bloqueo de fila sobre SysSequence), por eso ya no se pasa
    // ni se leen las secuencias "Factura" desde el frontend. sequencename/consecutiveprefix
    // usan los defaults del RPC ('Factura' / 'FAC-').
    const { data, error } = await this.supabase.rpc('create_invoice_with_details_by_company',
      {
        customerid: customerId,
        subtotal: subtotal,
        discount: discount,
        tax: tax,
        total: total,
        invoicetype: invoiceType,
        pendingamount: pendingAmount,
        companyid: companyId,
        paymenttype: paymentType,
        doctype: docType,
        duedate: dueDate,
        lines: lines
      });
    if (error) {
      console.error('Error al guardar la factura:', error.message);
      throw error;
    }
    return data as { invoice_id: number; invoice_consecutive: string };
  }

  async getSequenceByCompany(sequenceName: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_sequence_num_by_company', 
      {
        sequencename: sequenceName,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener la secuencia:', error.message);
      throw error;
    }
    return data;
  }

  async updateSequenceByCompany(sequenceName: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('update_sequence_num_by_company', 
      {
        sequencename: sequenceName,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener la secuencia:', error.message);
      throw error;
    }
    return data;
  }

  async getCompanyInfo(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_company_info', 
      {
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener informacion de empresa:', error.message);
      throw error;
    }
    return data;
  }

  async getTransactionsByCompany(customerid: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_transactions_to_pay_by_company', 
      {
        customerid: customerid,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener informacion de empresa:', error.message);
      throw error;
    }
    return data;
  }

  async createTransactionByCompany(docuRef: string, amount: number, pendingAmount: number, origDoc: number, customerid: number, companyId: number, docType: string, interestAmount: number = 0) {
    const { data, error } = await this.supabase.rpc('create_transaction_by_company', 
      {
        docuref: docuRef,
        amount: amount,
        pendingamount: pendingAmount,
        origdocument: origDoc,
        customerid: customerid,
        companyid: companyId,
        doctype: docType
      });
    if (error) {
      console.error('Error al obtener informacion de empresa:', error.message);
      throw error;
    }
    return data;
  }

  async createPaymentByCompany(amount: number, paymentConsecutive: string, customerid: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('create_payment_by_company', 
      {
        amount: amount,
        paymentconsecutive: paymentConsecutive,
        customerid: customerid,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener informacion de empresa:', error.message);
      throw error;
    }
    return data;
  }

  async getTransactionsByTypeByCompany(invoiceType: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_transactions_to_pay_by_type_by_company', 
      {
        transname: invoiceType,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener informacion de empresa:', error.message);
      throw error;
    }
    return data;
  }

  async createPaymentSplitByCompany(paymentId: number, paymentType: string, amount: number, companyId: number, paymentReference: string) {
    const { data, error } = await this.supabase.rpc('create_payment_split_by_company', 
      {
        paymentid: paymentId,
        paymenttype: paymentType,
        amount: amount,
        companyid: companyId,
        paymentreference: paymentReference
      });
    if (error) {
      console.error('Error al guardar el metodo de pago:', error.message);
      throw error;
    }
    return data;
  }

  async getSalesForDayByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_transactions_by_day_by_company', 
      {
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las transacciones del dia:', error.message);
      throw error;
    }
    return data;
  }

  async getPaymentsForDayByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_payment_origin_today_by_company', 
      {
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las transacciones del dia:', error.message);
      throw error;
    }
    return data;
  }

  async createCashClosureByCompany(
    amount: number,
    totalToday: number,
    bill50: number,
    bill20: number,
    bill10: number,
    bill5: number,
    bill2: number,
    bill1: number,
    coin500: number,
    coin100: number,
    coin50: number,
    coin25: number,
    coin10: number,
    coin5: number,
    cashClosureType: string,
    notes: string,
    companyId: number,
    htmlReport: string
  ) {
    const { data, error } = await this.supabase.rpc('create_cash_closure_by_company', 
      {
        amount: amount,
        totaltoday: totalToday,
        bill50: bill50,
        bill20: bill20,
        bill10: bill10,
        bill5: bill5,
        bill2: bill2,
        bill1: bill1,
        coin500: coin500,
        coin100: coin100,
        coin50: coin50,
        coin25: coin25,
        coin10: coin10,
        coin5: coin5,
        cashclosuretype: cashClosureType,
        notes: notes,
        companyid: companyId,
        htmlreport: htmlReport
      });
    if (error) {
      console.error('Error al guardar cierre de caja:', error.message);
      throw error;
    }
    return data;
  }

  async getTotalSalesForDateByCompany(customerId: number, dateFrom: string, dateTo:string, companyId: number, range: string) {
    const { data, error } = await this.supabase.rpc('get_total_sales_for_report_by_company', 
      {
        datefrom: dateFrom,
        dateto: dateTo,
        customerid: customerId,
        range: range,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las transacciones del dia:', error.message);
      throw error;
    }
    return data;
  }

    async getExpensesForDateByCompany(dateFrom: string, dateTo:string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_total_expenses_for_report_by_company', 
      {
        datefrom: dateFrom,
        dateto: dateTo,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener los gastos del dia:', error.message);
      throw error;
    }
    return data;
  }

  async getTotalPaymentForDateByCompany(customerId: number, dateFrom: string, dateTo: string, companyId: number, range: string) {

    const { data, error } = await this.supabase.rpc('get_total_by_payment_by_company', 
      {
        datefrom: dateFrom,
        dateto: dateTo,
        customerid: customerId,
        range: range,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las transacciones del dia:', error.message);
      throw error;
    }
    return data;
  }

  async getInventoryByCategoryByCompany(companyId: number) {

    const { data, error } = await this.supabase.rpc('get_invent_total_by_category_by_company', 
      {
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las transacciones del dia:', error.message);
      throw error;
    }
    return data;
  }

  async getTotalSalesByCategoryByCompany(customerId: number, dateFrom: string, dateTo: string, companyId: number, range: string) {

    const { data, error } = await this.supabase.rpc('get_sales_total_by_category_by_company', 
      {
        datefrom: dateFrom,
        dateto: dateTo,
        customerid: customerId,
        range: range,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las transacciones del dia:', error.message);
      throw error;
    }
    return data;
  }
  async checkClosuByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('check_if_closure_has_been_done', 
      {
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las transacciones del dia:', error.message);
      throw error;
    }
    return data;
  }

  async getTotalByPriceByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_total_invent_with_price_by_company', 
      {
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las transacciones del dia:', error.message);
      throw error;
    }
    return data;
  }

  async createReturnOrdenByCompany(itemId: string, invoiceConsecutive: string, quantity: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('create_devolution_by_company', 
      {
        itemid: itemId,
        invoicenum: invoiceConsecutive,
        quantity: quantity,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener crear la devolucion del producto:', error.message);
      throw error;
    }
    return data;
  }

  async getTransactionsToUseByCompany(customerid: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_transactions_to_use_by_company', 
      {
        customerid: customerid,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener informacion de empresa:', error.message);
      throw error;
    }
    return data;
  }

  async updateNCByCompany(custTransId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('update_nc_by_company', 
      {
        custtransid: custTransId,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener informacion de empresa:', error.message);
      throw error;
    }
    return data;
  }

  async getAllTransactionsByCompany(customerid: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_all_transactions_by_customer_company', 
      {
        customerid: customerid,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener informacion de empresa:', error.message);
      throw error;
    }
    return data;
  }

  async getExpensesByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_expenses_by_company', 
      {
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener informacion de empresa:', error.message);
      throw error;
    }
    return data;
  }

  async createExpenseByCompany(expenseDescription: string, expenseAmount: number, payWithCash: boolean, companyId: number) {
    const { data, error } = await this.supabase.rpc('create_expense_by_company', 
      {
        expensedescription: expenseDescription,
        expenseamount: expenseAmount,
        paywithcash: payWithCash,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener crear la devolucion del producto:', error.message);
      throw error;
    }
    return data;
  }

  async updateInterestByCompany(custTransId: number, interestAmount: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('update_interest_by_transaction_by_company', 
      {
        custtransid: custTransId,
        interestamount: interestAmount,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener informacion de empresa:', error.message);
      throw error;
    }
    return data;
  }

  async getInvoiceToReturnbyCompany(invoiceId: string, customerId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_invoice_to_return_by_company', 
      {
        invoiceid: invoiceId,
        customerid: customerId,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener informacion de empresa:', error.message);
      throw error;
    }
    return data;
  }

  async getTransactionsForDateByTypeByCompany(dateFrom: string, dateTo:string, companyId: number, type: string) {

    const { data, error } = await this.supabase.rpc('get_transactions_by_date_by_type_by_company', 
      {
        datefrom: dateFrom,
        dateto: dateTo,
        type: type,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las transacciones del dia:', error.message);
      throw error;
    }
    return data;
  }

  async getTransactionsForDateByPaymentByCompany(dateFrom: string, dateTo:string, companyId: number, type: string) {

    const { data, error } = await this.supabase.rpc('get_transactions_by_date_by_payment_by_company', 
      {
        datefrom: dateFrom,
        dateto: dateTo,
        type: type,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las transacciones del dia:', error.message);
      throw error;
    }
    return data;
  }

  async getTotalAbonosForDateByCompany(dateFrom: string, dateTo:string, companyId: number, type: string) {

    const { data, error } = await this.supabase.rpc('get_total_payments_by_document_by_company', 
      {
        datefrom: dateFrom,
        dateto: dateTo,
        doctype: type,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las transacciones del dia:', error.message);
      throw error;
    }
    return data;
  }

  async getInvoicesForFormalReportByCompany(dateFrom: string, dateTo: string, companyId: number, doctype: string, rangeFrom?: number, rangeTo?: number) {
    let query = this.supabase.rpc('get_invoices_for_formal_report_by_company',
      {
        datefrom: dateFrom,
        dateto: dateTo,
        companyid: companyId,
        doctype: doctype
      });
    if (rangeFrom !== undefined && rangeTo !== undefined) {
      query = query.range(rangeFrom, rangeTo);
    }
    const { data, error } = await query;
    if (error) {
      console.error('Error al obtener las facturas del informe formal:', error.message);
      throw error;
    }
    return data;
  }

  async getPaymentsForFormalReportByCompany(dateFrom: string, dateTo: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_payments_for_formal_report_by_company',
      {
        datefrom: dateFrom,
        dateto: dateTo,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener los pagos del informe formal:', error.message);
      throw error;
    }
    return data;
  }

  async getReceiptsForFormalReportByCompany(dateFrom: string, dateTo: string, companyId: number, doctype: string, rangeFrom?: number, rangeTo?: number) {
    let query = this.supabase.rpc('get_receipts_for_formal_report_by_company',
      {
        datefrom: dateFrom,
        dateto: dateTo,
        companyid: companyId,
        doctype: doctype
      });
    if (rangeFrom !== undefined && rangeTo !== undefined) {
      query = query.range(rangeFrom, rangeTo);
    }
    const { data, error } = await query;
    if (error) {
      console.error('Error al obtener los recibos del informe formal:', error.message);
      throw error;
    }
    return data;
  }

  async getBanksByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_banks_by_company', 
      {
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener informacion de bancos:', error.message);
      throw error;
    }
    return data;
  }

  async getTotalPaymentForCardByDateByCompany(dateFrom: string, dateTo: string, companyId: number) {

    const { data, error } = await this.supabase.rpc('get_total_by_card_by_bank_by_company', 
      {
        datefrom: dateFrom,
        dateto: dateTo,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las transacciones del dia:', error.message);
      throw error;
    }
    return data;
  }

  async saveHTMLReportForPaymentByCompany(html: string, paymentId: string, companyId: number) {

    const { data, error } = await this.supabase.rpc('save_html_report_for_payment_by_company', 
      {
        html: html,
        paymentid: paymentId,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener las transacciones del dia:', error.message);
      throw error;
    }
    return data;
  }

  async getCashClosureByDate(date: string, cashClosureType: string, companyId: number) {

    const { data, error } = await this.supabase.rpc('get_closure_by_date_by_company', 
      {
        datefrom: date,
        cashclosuretype: cashClosureType,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener el cierre del día:', error.message);
      throw error;
    }
    return data;
  }

    async cancelInvoiceByCompany(custTransId: number, companyId: number, invoiceId: number, reason: string) {

    const { data, error } = await this.supabase.rpc('cancel_invoice_by_company',
      {
        custtransid: custTransId,
        companyid: companyId,
        invoiceid: invoiceId,
        reason: reason
      });
    if (error) {
      console.error('Error al anular la factura:', error.message);
      throw error;
    }
    return data;
  }

  async createGiftCardByCompany(code: string, amount: number, companyId: number, expiresAt: string, invoiceId: number, detail: string | null) {
    const { data, error } = await this.supabase.rpc('create_giftcard_by_company',
      {
        code: code,
        amount: amount,
        companyid: companyId,
        expiresat: expiresAt,
        invoiceid: invoiceId,
        detail: detail
      });
    if (error) {
      console.error('Error al crear la Gift Card:', error.message);
      throw error;
    }
    return data;
  }

  async listGiftCardsByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('list_giftcards_by_company',
      {
        companyid: companyId
      });
    if (error) {
      console.error('Error al listar las Gift Cards:', error.message);
      throw error;
    }
    return data;
  }

  async getGiftCardByCode(code: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('get_giftcard_by_code',
      {
        code: code,
        companyid: companyId
      });
    if (error) {
      console.error('Error al consultar la Gift Card:', error.message);
      throw error;
    }
    return data;
  }

  async redeemGiftCardByCompany(code: string, amount: number, invoiceId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('redeem_giftcard_by_company',
      {
        code: code,
        amount: amount,
        invoiceid: invoiceId,
        companyid: companyId
      });
    if (error) {
      console.error('Error al redimir la Gift Card:', error.message);
      throw error;
    }
    return data;
  }

  async adjustGiftCardByCompany(giftCardId: number, deltaAmount: number, reason: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('adjust_giftcard_by_company',
      {
        giftcardid: giftCardId,
        deltaamount: deltaAmount,
        reason: reason,
        companyid: companyId
      });
    if (error) {
      console.error('Error al ajustar la Gift Card:', error.message);
      throw error;
    }
    return data;
  }

  async voidGiftCardByCompany(giftCardId: number, reason: string, companyId: number) {
    const { data, error } = await this.supabase.rpc('void_giftcard_by_company',
      {
        giftcardid: giftCardId,
        reason: reason,
        companyid: companyId
      });
    if (error) {
      console.error('Error al anular la Gift Card:', error.message);
      throw error;
    }
    return data;
  }

  async listGiftCardMovementsByCompany(giftCardId: number, companyId: number) {
    const { data, error } = await this.supabase.rpc('list_giftcard_movements_by_company',
      {
        giftcardid: giftCardId,
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener los movimientos de la Gift Card:', error.message);
      throw error;
    }
    return data;
  }

  async getGiftCardLiabilityByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_giftcard_liability_by_company',
      {
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener el pasivo de Gift Cards:', error.message);
      throw error;
    }
    return data;
  }

  async getGiftCardExpirationDaysByCompany(companyId: number) {
    const { data, error } = await this.supabase.rpc('get_giftcard_expiration_days_by_company',
      {
        companyid: companyId
      });
    if (error) {
      console.error('Error al obtener los días de vencimiento de Gift Card:', error.message);
      throw error;
    }
    return data;
  }
}
