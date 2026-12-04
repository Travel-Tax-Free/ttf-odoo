odoo.define("pos_taxfree.PosPrintTaxfree", function(require){
    'use strict';

    const Registries = require('point_of_sale.Registries');
    const ReceiptScreen = require('point_of_sale.ReceiptScreen');
    const { createTaxfree, printTaxfree } = require('pos_taxfree.taxfree_utils');

    const PosPrintTaxfree = (ReceiptScreen) =>
        class PosPrintTaxfree extends ReceiptScreen {
            setup() {
                super.setup();

                var order = this.currentOrder;
                var is_to_taxfree = order.is_to_taxfree();
                this.set_order_name(is_to_taxfree ? order.name : null);
            }

            get currentOrder() {
                return this.env.pos.get_order();
            }

            set_order_name(order_name) {
                this.order_name = order_name;
            }
            get_order_name(){
                return this.order_name;
            }

            // Pedido facturado con tax free: lo descarga.
            async click_print_taxfree() {
                await printTaxfree(this, this.currentOrder, null);
            }

            // Pedido facturado sin tax free (también si el alta al cobrar falló).
            async click_create_taxfree() {
                await createTaxfree(this, this.currentOrder, null);
            }
        }

    Registries.Component.extend(ReceiptScreen, PosPrintTaxfree);
    return PosPrintTaxfree;
});
