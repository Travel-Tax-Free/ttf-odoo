/** @odoo-module **/

import { signal } from "@odoo/owl";
import { FeedbackScreen } from "@point_of_sale/app/screens/feedback_screen/feedback_screen";
import { patch } from "@web/core/utils/patch";
import { createTaxfree, printTaxfree } from "@travel_tax_free/js/taxfree_utils";

// En Odoo 20 la pantalla que sigue al pago es FeedbackScreen (no hay ReceiptScreen).
patch(FeedbackScreen.prototype, {
    setup() {
        super.setup(...arguments);
        // true mientras se está creando el tax free del pedido
        this.taxfreePending = signal(false);
    },

    // El alta del tax free arranca al acabar la validación y no se espera:
    // el botón "Imprimir Tax Free" queda desactivado hasta que termina.
    async _afterWaitFinished() {
        await super._afterWaitFinished(...arguments);
        const promise = this.currentOrder?.taxfree_promise;
        if (promise && !this.currentOrder.get_taxfree_number() && !this.currentOrder.error_taxfree) {
            this.taxfreePending.set(true);
            try {
                await promise;
            } finally {
                this.taxfreePending.set(false);
            }
        }
    },

    // Con impresión automática la pantalla pasa sola al siguiente pedido. En los
    // pedidos tax free se espera a "Continuar" para no perder el botón.
    get isAutoSkip() {
        if (this.currentOrder?.is_to_taxfree()) {
            return false;
        }
        return super.isAutoSkip;
    },

    // Alta del tax free en curso (la automática al cobrar o la del botón).
    get taxfreeBusy() {
        return this.taxfreePending() || Boolean(this.currentOrder?.taxfree_pending);
    },

    get taxfreeOrderId() {
        const id = this.currentOrder?.id;
        return typeof id === "number" && id > 0 ? id : null;
    },

    async click_print_taxfree() {
        this.stopAutomaticSkip();
        const order = this.currentOrder;
        if (!order) return;
        await printTaxfree(this.env, order, this.taxfreeOrderId);
    },

    // Pedido facturado sin tax free (o el alta automática falló al cobrar).
    async click_create_taxfree() {
        this.stopAutomaticSkip();
        const order = this.currentOrder;
        if (!order) return;
        await createTaxfree(this.env, order, this.taxfreeOrderId);
    },
});
