# -*- coding: utf-8 -*-
# TraveltaxFree 2026 ©
import logging

from odoo import models, api, fields, http, _
from odoo.exceptions import ValidationError

_logger = logging.getLogger(__name__)

class pos_order(models.Model):
    _inherit = "pos.order"

    x_tax_free = fields.Boolean(string="Tax free")

    def _export_for_ui(self, order):
        # El listado de pedidos del TPV necesita saber si el pedido ya tiene
        # tax free para no ofrecer crearlo otra vez.
        res = super()._export_for_ui(order)
        res['taxfree_number'] = order.account_move.taxfree or False
        return res

    def generate_taxfree_from_order(self, pos=True):
        self.ensure_one()
        if not self.account_move:
            return {'code': '9999', 'msg': 'Esperando a que la factura se valide...'}

        response = self.account_move.generate_taxfree_from_invoice(pos=pos)
        if response and response.get('code') == '0000':
            self.write({
                'x_tax_free': True,
                'note': response.get('number'),
            })
        return response

    @api.model
    def generate_taxfree_from_order_name(self, order_name):
        order = self.search([('pos_reference', '=', order_name)], limit=1)
        if order:
            return order.generate_taxfree_from_order()
        return {'code': '404', 'msg': 'Pedido no encontrado en el servidor'}

    @api.model
    def create_taxfree_from_pos(self, order_id):
        """Tax free de un pedido ya pagado, desde el TPV: si el pedido no está
        facturado, valida el turista y lo factura antes de crear el tax free."""
        order = self.browse(order_id).exists()
        if not order:
            return {'code': '404', 'msg': 'Pedido con id {} no encontrado'.format(order_id)}
        if not order.account_move:
            check = order.partner_id.test_tourist()
            if check['code'] != '0000':
                return check
            order.action_pos_order_invoice()
        return order.generate_taxfree_from_order()

    @api.model
    def get_taxfree_pdf(self, order_id):
        """Número y PDF del tax free del pedido. El PDF solo existe si se guardó
        como adjunto (Ajustes, "Adjuntar documento")."""
        invoice = self.browse(order_id).exists().account_move
        return {
            'number': invoice.taxfree or False,
            'pdf': invoice._taxfree_pdf(),
        }
