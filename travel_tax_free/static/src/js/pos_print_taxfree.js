/** @odoo-module **/

import { signal } from "@odoo/owl";
import { FeedbackScreen } from "@point_of_sale/app/screens/feedback_screen/feedback_screen";
import { patch } from "@web/core/utils/patch";
import { _t } from "@web/core/l10n/translation";
import { AlertDialog } from "@web/core/confirmation_dialog/confirmation_dialog";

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

    async click_print_taxfree() {
        this.stopAutomaticSkip();
        const order = this.currentOrder;
        if (!order) return;

        if (order.error_taxfree) {
            this.pos.dialog.add(AlertDialog, {
                title: _t("Error Tax Free"),
                body: order.error_taxfree,
            });
        } else if (!order.get_taxfree_pdf()) {
            this.pos.dialog.add(AlertDialog, {
                title: _t("Error Tax Free"),
                body: _t(
                    "La factura se ha creado correctamente, pero ha habido un error " +
                    "inesperado creando el Tax Free. Por favor, comuníquese con su " +
                    "central para la creación manual del Tax Free."
                ),
            });
        } else {
            try {
                const byteCharacters = atob(order.get_taxfree_pdf());
                const byteArray = new Uint8Array(byteCharacters.length);
                for (let i = 0; i < byteCharacters.length; i++) {
                    byteArray[i] = byteCharacters.charCodeAt(i);
                }
                const blob = new Blob([byteArray], { type: "application/pdf" });
                const link = document.createElement("a");
                link.href = window.URL.createObjectURL(blob);
                link.target = "_blank";
                link.download = (order.get_taxfree_number() || order.name) + ".pdf";
                link.click();
                setTimeout(() => window.URL.revokeObjectURL(link.href), 100);
            } catch (err) {
                console.error("Error al procesar el PDF del Tax Free:", err);
                this.pos.dialog.add(AlertDialog, {
                    title: _t("Error de descarga"),
                    body: _t("No se pudo generar el archivo PDF para la descarga."),
                });
            }
        }
    }
});
