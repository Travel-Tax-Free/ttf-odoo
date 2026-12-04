odoo.define('pos_taxfree.PosTicketTaxfree', function (require) {
    'use strict';

    const Registries = require('point_of_sale.Registries');
    const TicketScreen = require('point_of_sale.TicketScreen');
    const { _t } = require('web.core');
    const { createTaxfree, printTaxfree } = require('pos_taxfree.taxfree_utils');

    // Listado de pedidos del TPV: "Tax Free" (imprimir) si el pedido ya lo
    // tiene y "Crear Tax Free" si no (facturando antes el pedido si hace falta).
    const PosTicketTaxfree = (TicketScreen) =>
        class PosTicketTaxfree extends TicketScreen {
            get taxfreeAction() {
                const order = this.getSelectedSyncedOrder();
                if (!order || !order.backendId || order.taxfree_pending) return false;
                return order.get_taxfree_number() ? 'print' : 'create';
            }

            async click_print_taxfree() {
                const order = this.getSelectedSyncedOrder();
                await printTaxfree(this, order, order.backendId);
            }

            async click_create_taxfree() {
                const order = this.getSelectedSyncedOrder();
                if (!order.get_partner() && !(await this._selectTaxfreePartner(order))) return;
                await createTaxfree(this, order, order.backendId);
                // Refresca el pedido en el listado (factura y número de tax free),
                // como hace Odoo tras facturar desde aquí.
                this.env.pos._invalidateSyncedOrdersCache([order.backendId]);
                await this._fetchSyncedOrders();
            }

            async _selectTaxfreePartner(order) {
                const { confirmed } = await this.showPopup('ConfirmPopup', {
                    title: _t('Tax Free'),
                    body: _t('El pedido no tiene cliente. ¿Quiere seleccionar el turista?'),
                });
                if (!confirmed) return false;
                const { confirmed: selected, payload: partner } = await this.showTempScreen('PartnerListScreen');
                if (!selected || !partner) return false;
                await this.rpc({
                    model: 'pos.order',
                    method: 'write',
                    args: [[order.backendId], { partner_id: partner.id }],
                });
                order.set_partner(partner);
                return true;
            }
        };

    Registries.Component.extend(TicketScreen, PosTicketTaxfree);
    return PosTicketTaxfree;
});
