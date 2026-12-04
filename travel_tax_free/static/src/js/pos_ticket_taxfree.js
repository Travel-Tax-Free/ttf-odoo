/** @odoo-module **/

import { TicketScreen } from "@point_of_sale/app/screens/ticket_screen/ticket_screen";
import { ConfirmPopup } from "@point_of_sale/app/utils/confirm_popup/confirm_popup";
import { patch } from "@web/core/utils/patch";
import { _t } from "@web/core/l10n/translation";
import { createTaxfree, printTaxfree } from "@travel_tax_free/js/taxfree_utils";

// Listado de pedidos del TPV: "Imprimir Tax Free" si el pedido ya lo tiene y
// "Crear Tax Free" si no (facturando antes el pedido si hace falta).
patch(TicketScreen.prototype, {
    get taxfreeAction() {
        const order = this.getSelectedOrder();
        if (!order?.backendId || order.taxfree_pending) return false;
        return order.get_taxfree_number() ? "print" : "create";
    },

    async click_print_taxfree() {
        const order = this.getSelectedOrder();
        await printTaxfree(this.env, order, order.backendId);
    },

    async click_create_taxfree() {
        const order = this.getSelectedOrder();
        if (!order.get_partner() && !(await this._selectTaxfreePartner(order))) return;
        await createTaxfree(this.env, order, order.backendId);
        // Refresca el pedido en el listado (factura y número de tax free).
        this.pos._invalidateSyncedOrdersCache([order.backendId]);
        await this._fetchSyncedOrders();
    },

    async _selectTaxfreePartner(order) {
        const { confirmed } = await this.popup.add(ConfirmPopup, {
            title: _t("Tax Free"),
            body: _t("El pedido no tiene cliente. ¿Quiere seleccionar el turista?"),
        });
        if (!confirmed) return false;
        const { confirmed: selected, payload: partner } =
            await this.pos.showTempScreen("PartnerListScreen");
        if (!selected || !partner) return false;
        await this.orm.write("pos.order", [order.backendId], { partner_id: partner.id });
        order.set_partner(partner);
        return true;
    },
});
