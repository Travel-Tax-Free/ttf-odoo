/** @odoo-module **/

import { AlertDialog } from "@web/core/confirmation_dialog/confirmation_dialog";
import { _t } from "@web/core/l10n/translation";

// Utilidades del tax free compartidas por el alta automática al cobrar, el
// listado de pedidos (TicketScreen) y la pantalla que sigue al pago (FeedbackScreen).

export function showTaxfreeError(env, body) {
    env.services.dialog.add(AlertDialog, { title: _t("Error Tax Free"), body });
}

function errorMessage(e) {
    return e.data?.message || e.message || _t("Error de comunicación con el servidor.");
}

export function downloadPdf(env, pdfBase64, name) {
    try {
        const bytes = Uint8Array.from(atob(pdfBase64), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
        const link = Object.assign(document.createElement("a"), { href: url, download: `${name}.pdf` });
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 100);
    } catch (err) {
        console.error("Error al procesar el PDF del Tax Free:", err);
        showTaxfreeError(env, _t("No se pudo generar el archivo PDF para la descarga."));
    }
}

/** Id del pedido en el servidor, o null si aún no se ha sincronizado. */
export function taxfreeOrderId(order) {
    const id = order?.id;
    return typeof id === "number" && id > 0 ? id : null;
}

/**
 * Crea el tax free de un pedido ya pagado. Sirve para el alta automática al
 * cobrar y para los botones "Crear Tax Free". Mientras dura, el pedido queda
 * con taxfree_pending: las pantallas no ofrecen crearlo y una segunda llamada
 * no hace nada. Si va bien guarda número y PDF en el pedido; si no, guarda el
 * error en error_taxfree y lo muestra. Devuelve true si se ha creado.
 *
 * Opciones:
 * - block: bloquea la pantalla mientras dura (el alta automática no la bloquea).
 * - download: descarga el PDF al terminar.
 * - invoice: si el pedido no está facturado, lo factura antes. El alta
 *   automática no lo hace: el pedido se factura al cobrar y el servidor espera
 *   a que la factura exista.
 */
export async function createTaxfree(env, order, { block = true, download = true, invoice = true } = {}) {
    if (order.taxfree_pending) return false;
    const { orm, ui } = env.services;
    const orderId = taxfreeOrderId(order);
    const method = invoice ? "create_taxfree_from_pos" : "generate_taxfree_from_order_id";
    let res = null;
    let msg = null;
    order.taxfree_pending = true;
    if (block) {
        ui.block({ message: _t("Generando el Tax Free, espere por favor...") });
    }
    try {
        res = orderId
            ? await orm.call("pos.order", method, [orderId])
            : await orm.call("pos.order", "generate_taxfree_from_order_name", [order.name]);
    } catch (e) {
        msg = errorMessage(e);
    } finally {
        if (block) {
            ui.unblock();
        }
        order.taxfree_pending = false;
    }

    if (res?.code === "0000") {
        order.set_taxfree_pdf(res.check);
        order.set_taxfree_number(res.number);
        order.error_taxfree = false;
        // Sin PDF si el tax free ya existía y no se guardó como adjunto.
        if (download && res.check) {
            downloadPdf(env, res.check, res.number || order.name);
        }
        return true;
    }
    msg = msg || String(res?.msg || _t("Error desconocido.")).replace(/^'+|'+$/g, "").trim();
    order.error_taxfree = msg;
    showTaxfreeError(
        env,
        _t("Ha ocurrido un problema al crear el taxfree, por favor contacte con Travel Tax Free. Error: ") + msg
    );
    return false;
}

/**
 * Descarga el PDF del tax free: el que tiene el pedido en memoria o, si no,
 * el guardado en el servidor.
 */
export async function printTaxfree(env, order) {
    const orderId = taxfreeOrderId(order);
    let pdf = order.get_taxfree_pdf();
    let number = order.get_taxfree_number();
    if (!pdf && orderId) {
        try {
            ({ pdf, number } = await env.services.orm.call("pos.order", "get_taxfree_pdf", [orderId]));
        } catch (e) {
            showTaxfreeError(env, errorMessage(e));
            return;
        }
    }
    if (!pdf) {
        showTaxfreeError(env, number
            ? _t("El Tax Free %s está creado, pero su PDF no se guardó en Odoo (Ajustes: \"Adjuntar documento\"). Solicítelo a Travel Tax Free.", number)
            : _t("El pedido no tiene Tax Free."));
        return;
    }
    downloadPdf(env, pdf, number || order.name);
}
