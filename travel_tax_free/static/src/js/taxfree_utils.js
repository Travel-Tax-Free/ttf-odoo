/** @odoo-module **/

import { AlertDialog } from "@web/core/confirmation_dialog/confirmation_dialog";
import { _t } from "@web/core/l10n/translation";

// Utilidades del tax free compartidas por el listado de pedidos (TicketScreen)
// y la pantalla que sigue al pago (FeedbackScreen).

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

/**
 * Crea el tax free de un pedido ya pagado (facturándolo antes si hace falta),
 * con la pantalla bloqueada mientras dura. Si va bien, guarda número y PDF en
 * el pedido y descarga el PDF. Devuelve true si se ha creado.
 */
export async function createTaxfree(env, order, orderId) {
    // Una segunda pulsación, o el alta automática al cobrar aún en curso.
    if (order.taxfree_pending) return false;
    const { orm, ui } = env.services;
    let res = null;
    let msg = null;
    order.taxfree_pending = true;
    ui.block({ message: _t("Generando el Tax Free, espere por favor...") });
    try {
        res = orderId
            ? await orm.call("pos.order", "create_taxfree_from_pos", [orderId])
            : await orm.call("pos.order", "generate_taxfree_from_order_name", [order.name]);
    } catch (e) {
        msg = errorMessage(e);
    } finally {
        ui.unblock();
        order.taxfree_pending = false;
    }

    if (res?.code === "0000") {
        order.set_taxfree_pdf(res.check);
        order.set_taxfree_number(res.number);
        order.error_taxfree = false;
        // Sin PDF si el tax free ya existía y no se guardó como adjunto.
        if (res.check) {
            downloadPdf(env, res.check, res.number || order.name);
        }
        return true;
    }
    msg = msg || String(res?.msg || _t("Error desconocido.")).replace(/^'+|'+$/g, "").trim();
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
export async function printTaxfree(env, order, orderId) {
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
