/** @odoo-module **/

import { ReceiptScreen } from "@point_of_sale/app/screens/receipt_screen/receipt_screen";
import { patch } from "@web/core/utils/patch";
import { createTaxfree, printTaxfree } from "@travel_tax_free/js/taxfree_utils";

// Pantalla del recibo: "Imprimir Tax Free" si el pedido lo tiene y "Crear Tax
// Free" si está facturado sin él (también cuando el alta falló al cobrar).
// currentOrder es el getter nativo de Odoo 19: no se sobrescribe.
patch(ReceiptScreen.prototype, {
    async click_print_taxfree() {
        if (!this.currentOrder) return;
        await printTaxfree(this.env, this.currentOrder);
    },

    async click_create_taxfree() {
        if (!this.currentOrder) return;
        await createTaxfree(this.env, this.currentOrder);
    },
});
