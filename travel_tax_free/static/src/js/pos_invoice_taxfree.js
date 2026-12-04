/** @odoo-module **/

import { PaymentScreen } from "@point_of_sale/app/screens/payment_screen/payment_screen";
import OrderPaymentValidation from "@point_of_sale/app/utils/order_payment_validation";
import { patch } from "@web/core/utils/patch";
import { AlertDialog } from "@web/core/confirmation_dialog/confirmation_dialog";
import { _t } from "@web/core/l10n/translation";
import { createTaxfree } from "@travel_tax_free/js/taxfree_utils";

// Botones de la pantalla de pago
patch(PaymentScreen.prototype, {
    click_taxfree() {
        const order = this.currentOrder;
        const newState = !order.is_to_taxfree();
        order.set_to_taxfree(newState);
        if (newState && !order.isToInvoice()) {
            order.setToInvoice(true);
        }
    },

    async toggleIsToInvoice() {
        const order = this.currentOrder;
        if (order.isToInvoice() && order.is_to_taxfree()) {
            order.set_to_taxfree(false);
        }
        return await super.toggleIsToInvoice(...arguments);
    },
});

// Validación del pedido: en Odoo 20 vive en OrderPaymentValidation
patch(OrderPaymentValidation.prototype, {
    // Validación antes de confirmar pedido
    async askBeforeValidation() {
        const order = this.order;
        const isTaxFree = order?.is_to_taxfree() || false;
        const partner = order?.partner_id;

        if (isTaxFree) {
            if (!partner) {
                this.pos.dialog.add(AlertDialog, {
                    title: _t("Error Tax Free"),
                    body: _t("Seleccione un cliente antes de continuar."),
                });
                return false;
            }
            const orm = this.pos.env.services.orm;
            const res = await orm.call(
                "res.partner", "test_tourist_id", [partner.id]
            );
            if (res && res.code !== "0000") {
                this.pos.dialog.add(AlertDialog, {
                    title: _t("Error Tax Free"),
                    body: res.msg,
                });
                return false;
            }
        }
        return await super.askBeforeValidation(...arguments);
    },

    // Generar Tax Free, con el pedido y la factura ya creados. No se espera:
    // la pantalla que sigue al pago sale enseguida y muestra "Generando Tax
    // Free…" mientras dura (order.taxfree_pending).
    async afterOrderValidation() {
        const result = await super.afterOrderValidation(...arguments);

        const order = this.order;
        if (order?.is_to_taxfree() && !order.get_taxfree_number()) {
            createTaxfree(this.pos.env, order, { block: false, download: false, invoice: false });
        }
        return result;
    },
});
