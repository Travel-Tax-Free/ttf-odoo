/** @odoo-module **/

import { FeedbackScreen } from "@point_of_sale/app/screens/feedback_screen/feedback_screen";
import { patch } from "@web/core/utils/patch";
import { createTaxfree, printTaxfree } from "@travel_tax_free/js/taxfree_utils";

// En Odoo 20 la pantalla que sigue al pago es FeedbackScreen (no hay ReceiptScreen).
// Mientras se crea el tax free, el botón muestra "Generando Tax Free…": lo
// indica order.taxfree_pending, y el pedido es reactivo.
patch(FeedbackScreen.prototype, {
    // Con impresión automática la pantalla pasa sola al siguiente pedido. En los
    // pedidos tax free se espera a "Continuar" para no perder el botón.
    get isAutoSkip() {
        if (this.currentOrder?.is_to_taxfree()) {
            return false;
        }
        return super.isAutoSkip;
    },

    async click_print_taxfree() {
        this.stopAutomaticSkip();
        if (!this.currentOrder) return;
        await printTaxfree(this.env, this.currentOrder);
    },

    // Pedido facturado sin tax free (o el alta automática falló al cobrar).
    async click_create_taxfree() {
        this.stopAutomaticSkip();
        if (!this.currentOrder) return;
        await createTaxfree(this.env, this.currentOrder);
    },
});
