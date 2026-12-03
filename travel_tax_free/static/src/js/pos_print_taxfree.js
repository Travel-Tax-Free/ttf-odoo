/** @odoo-module **/

import { ReceiptScreen } from "@point_of_sale/app/screens/receipt_screen/receipt_screen";
import { patch } from "@web/core/utils/patch";
import { createTaxfree, printTaxfree } from "@travel_tax_free/js/taxfree_utils";

// Pantalla del recibo: "Imprimir Tax Free" si el pedido lo tiene y "Crear Tax
// Free" si está facturado sin él (también cuando el alta falló al cobrar).
// En Odoo 17 currentOrder lo fija el setup() de ReceiptScreen.
patch(ReceiptScreen.prototype, {
    get taxfreeOrderId() {
        return this.pos.validated_orders_name_server_id_map[this.currentOrder.name] || null;
    },

    async click_print_taxfree() {
        await printTaxfree(this.env, this.currentOrder, this.taxfreeOrderId);
    },

    async click_create_taxfree() {
        await createTaxfree(this.env, this.currentOrder, this.taxfreeOrderId);
    },
});
