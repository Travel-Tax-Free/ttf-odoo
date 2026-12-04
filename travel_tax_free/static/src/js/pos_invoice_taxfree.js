/** @odoo-module **/

import { PaymentScreen } from "@point_of_sale/app/screens/payment_screen/payment_screen";
import OrderPaymentValidation from "@point_of_sale/app/utils/order_payment_validation";
import { patch } from "@web/core/utils/patch";
import { AlertDialog } from "@web/core/confirmation_dialog/confirmation_dialog";
import { _t } from "@web/core/l10n/translation";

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
    // la pantalla que sigue al pago sale enseguida y solo el botón
    // "Imprimir Tax Free" espera a que termine (order.taxfree_promise).
    async afterOrderValidation() {
        const result = await super.afterOrderValidation(...arguments);

        const order = this.order;
        if (order?.is_to_taxfree() && !order.get_taxfree_number() && !order.taxfree_promise) {
            order.taxfree_promise = this._generateTaxFree(order);
        }
        return result;
    },

    async _generateTaxFree(order) {
        const orm = this.pos.env.services.orm;
        let res = null;

        // Mientras dura, ni el listado de pedidos ni la pantalla siguiente
        // ofrecen "Crear Tax Free", para no pedir el mismo dos veces.
        order.taxfree_pending = true;
        try {
            const orderId = (order.id && typeof order.id === "number" && order.id > 0)
                ? order.id
                : null;

            res = orderId
                ? await orm.call("pos.order", "generate_taxfree_from_order_id", [orderId])
                : await orm.call("pos.order", "generate_taxfree_from_order_name", [order.name]);

        } catch (e) {
            res = { code: "EXCEPTION", msg: e.message || "Error de comunicación con el servidor Tax Free." };
        } finally {
            order.taxfree_pending = false;
        }

        if (res && res.code === "0000") {
            order.set_taxfree_pdf(res.check);
            order.set_taxfree_number(res.number);
        } else {
            const errorMsg = (res && res.msg)
                ? String(res.msg).replace(/^'+|'+$/g, "").trim()
                : "Error desconocido.";

            order.error_taxfree = errorMsg;

            this.pos.dialog.add(AlertDialog, {
                title: _t("Error Tax Free"),
                body: _t("Ha ocurrido un problema al crear el taxfree, por favor contacte con Travel Tax Free. Error: ") + errorMsg,
            });
        }
    },
});
