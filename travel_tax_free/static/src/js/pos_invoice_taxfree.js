/** @odoo-module **/

import { PaymentScreen } from "@point_of_sale/app/screens/payment_screen/payment_screen";
import { patch } from "@web/core/utils/patch";
import { AlertDialog } from "@web/core/confirmation_dialog/confirmation_dialog";
import { _t } from "@web/core/l10n/translation";
import { createTaxfree } from "@travel_tax_free/js/taxfree_utils";

patch(PaymentScreen.prototype, {
    async validateOrder(isForceValidate) {
        const order = this.currentOrder;

        const isTaxFree = order?.is_to_taxfree() || false;
        const partner   = order?.partner_id;

        // Validación antes de confirmar pedido
        if (isTaxFree) {
            if (!partner) {
                this.pos.dialog.add(AlertDialog, {
                    title: _t("Error Tax Free"),
                    body: _t("Seleccione un cliente antes de continuar."),
                });
                return;
            }
            const orm = this.env.services.orm;
            const res = await orm.call(
                "res.partner", "test_tourist_id", [partner.id]
            );
            if (res && res.code !== "0000") {
                this.pos.dialog.add(AlertDialog, {
                    title: _t("Error Tax Free"),
                    body: res.msg,
                });
                return;
            }
        }

        // Guardar pedido + factura y navegar al recibo
        await super.validateOrder(...arguments);

        // Generar Tax Free. Ya se ve el recibo: hasta que conteste Travel Tax
        // Free (puede tardar varios segundos) se bloquea la pantalla y el recibo
        // no ofrece "Crear Tax Free", para no pedir el mismo dos veces.
        if (isTaxFree) {
            await createTaxfree(this.env, order, { download: false, invoice: false });
        }
    },

    click_taxfree() {
        const order = this.currentOrder;
        const newState = !order.is_to_taxfree();
        order.set_to_taxfree(newState);
        if (newState && !order.isToInvoice()) {
            order.setToInvoice(true);
        }
    },

    toggleIsToInvoice() {
        const order = this.currentOrder;
        if (order.isToInvoice() && order.is_to_taxfree()) {
            order.set_to_taxfree(false);
        }
        super.toggleIsToInvoice(...arguments);
    },
});