odoo.define('pos_taxfree.taxfree_utils', function (require) {
    'use strict';

    // Utilidades del tax free compartidas por el listado de pedidos
    // (TicketScreen) y la pantalla del recibo (ReceiptScreen). Reciben el
    // componente desde el que se llaman, para usar su rpc, popups y entorno.

    const { _t } = require('web.core');

    function showTaxfreeError(component, body) {
        component.showPopup('ErrorPopup', { title: _t('Error Tax Free'), body });
    }

    function errorMessage(e) {
        return (e && (e.message && e.message.data && e.message.data.message))
            || (e && e.message && typeof e.message === 'string' && e.message)
            || _t('Error de comunicación con el servidor.');
    }

    function downloadPdf(component, pdfBase64, name) {
        try {
            const bytes = Uint8Array.from(atob(pdfBase64), (c) => c.charCodeAt(0));
            const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
            const link = Object.assign(document.createElement('a'), { href: url, download: `${name}.pdf` });
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 100);
        } catch (err) {
            console.error('Error al procesar el PDF del Tax Free:', err);
            showTaxfreeError(component, _t('No se pudo generar el archivo PDF para la descarga.'));
        }
    }

    /**
     * Crea el tax free de un pedido ya pagado (facturándolo antes si hace
     * falta), con la pantalla bloqueada mientras dura. Mientras tanto el pedido
     * queda con taxfree_pending: las pantallas no ofrecen crearlo y una segunda
     * pulsación no hace nada. Si va bien, guarda número y PDF en el pedido y
     * descarga el PDF. Devuelve true si se ha creado.
     */
    async function createTaxfree(component, order, orderId) {
        if (order.taxfree_pending) return false;
        const ui = component.env.services.ui;
        let res = null;
        let msg = null;
        order.taxfree_pending = true;
        ui.block();
        try {
            res = orderId
                ? await component.rpc({ model: 'pos.order', method: 'create_taxfree_from_pos', args: [orderId] })
                : await component.rpc({ model: 'pos.order', method: 'generate_taxfree_from_order_name', args: [order.name] });
        } catch (e) {
            msg = errorMessage(e);
        } finally {
            ui.unblock();
            order.taxfree_pending = false;
        }

        if (res && res.code === '0000') {
            order.set_taxfree_pdf(res.check);
            order.set_taxfree_number(res.number);
            order.error_taxfree = false;
            // Sin PDF si el tax free ya existía y no se guardó como adjunto.
            if (res.check) {
                downloadPdf(component, res.check, res.number || order.name);
            }
            return true;
        }
        msg = msg || String((res && res.msg) || _t('Error desconocido.')).replace(/^'+|'+$/g, '').trim();
        order.error_taxfree = msg;
        showTaxfreeError(
            component,
            _t('Ha ocurrido un problema al crear el taxfree, por favor contacte con Travel Tax Free. Error: ') + msg
        );
        return false;
    }

    /**
     * Descarga el PDF del tax free: el que tiene el pedido en memoria o, si no,
     * el guardado en el servidor.
     */
    async function printTaxfree(component, order, orderId) {
        let pdf = order.get_taxfree_pdf();
        let number = order.get_taxfree_number();
        if (!pdf && orderId) {
            try {
                ({ pdf, number } = await component.rpc({
                    model: 'pos.order', method: 'get_taxfree_pdf', args: [orderId],
                }));
            } catch (e) {
                showTaxfreeError(component, errorMessage(e));
                return;
            }
        }
        if (!pdf) {
            showTaxfreeError(component, number
                ? _t('El Tax Free ') + number + _t(' está creado, pero su PDF no se guardó en Odoo (Ajustes: "Adjuntar documento"). Solicítelo a Travel Tax Free.')
                : _t('El pedido no tiene Tax Free.'));
            return;
        }
        downloadPdf(component, pdf, number || order.name);
    }

    return { showTaxfreeError, downloadPdf, createTaxfree, printTaxfree };
});
