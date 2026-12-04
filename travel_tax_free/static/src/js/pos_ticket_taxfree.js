/** @odoo-module **/

import { TicketScreen } from "@point_of_sale/app/screens/ticket_screen/ticket_screen";
import { PartnerList } from "@point_of_sale/app/screens/partner_list/partner_list";
import { ask, makeAwaitable } from "@point_of_sale/app/utils/make_awaitable_dialog";
import { patch } from "@web/core/utils/patch";
import { _t } from "@web/core/l10n/translation";
import { createTaxfree, printTaxfree } from "@travel_tax_free/js/taxfree_utils";

// Listado de pedidos del TPV: "Imprimir Tax Free" si el pedido ya lo tiene y
// "Crear Tax Free" si no (facturando antes el pedido si hace falta).
patch(TicketScreen.prototype, {
    get taxfreeAction() {
        const order = this.getSelectedOrder();
        if (!order || typeof order.id !== "number" || order.taxfree_pending) return false;
        return order.get_taxfree_number() ? "print" : "create";
    },

    async click_print_taxfree() {
        const order = this.getSelectedOrder();
        await printTaxfree(this.env, order, order.id);
    },

    async click_create_taxfree() {
        const order = this.getSelectedOrder();
        if (!order.getPartner() && !(await this._selectTaxfreePartner(order))) return;
        if (await createTaxfree(this.env, order, order.id)) {
            // Refresca el pedido en el listado (factura y número de tax free).
            await this.pos.data.loadServerOrders([["id", "=", order.id]]);
        }
    },

    async _selectTaxfreePartner(order) {
        const confirmed = await ask(this.dialog, {
            title: _t("Tax Free"),
            body: _t("El pedido no tiene cliente. ¿Quiere seleccionar el turista?"),
        });
        if (!confirmed) return false;
        const partner = await makeAwaitable(this.dialog, PartnerList, { order });
        if (!partner) return false;
        await this.pos.data.ormWrite("pos.order", [order.id], { partner_id: partner.id });
        return true;
    },
});
