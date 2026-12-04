import type { Sale } from "../types"
import { formatCurrency } from "./format"
import { PAYMENT_METHOD_LABELS } from "./sales"

// Days the customer has to exchange or return. The same for every store for now, so it lives
// here (one place to change) instead of in a per-store setting.
export const RETURN_DAYS = 7

// the deadline counts from the day of the sale
export function returnDeadline(sale: Sale): Date {
    const deadline = new Date(sale.created_at)
    deadline.setDate(deadline.getDate() + RETURN_DAYS)

    return deadline
}

// the currency formatter uses a non-breaking space: a plain one is safer in a chat message
function money(value: number): string {
    return formatCurrency(value).replace(/ /g, " ")
}

// one item as a line: "2x Whey (Baunilha) — R$ 200,00"
export function receiptItemLine(item: Sale["items"][number]): string {
    const variation = item.variation_name === "Padrão" ? "" : ` (${item.variation_name})`
    const price = item.is_gift ? "brinde" : money(item.unit_price * item.quantity)

    return `${item.quantity}x ${item.product_name}${variation} — ${price}`
}

// The text the seller copies or sends on WhatsApp. It never carries cost or profit.
export function receiptText(sale: Sale, storeName: string): string {
    const when = new Date(sale.created_at)
    const lines: string[] = [
        `*${storeName}*`,
        `Recibo da compra #${sale.id}`,
        `${when.toLocaleDateString("pt-BR")} às ${when.toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
        })}`,
    ]

    if (sale.customer_name) lines.push("", `Cliente: ${sale.customer_name}`)

    lines.push("", "*Itens*", ...sale.items.map(receiptItemLine), "")

    if (sale.discount > 0) {
        lines.push(`Subtotal: ${money(sale.subtotal)}`, `Desconto: − ${money(sale.discount)}`)
    }

    lines.push(`*Total: ${money(sale.total)}*`)

    if (sale.payments.length > 0) {
        lines.push(
            "",
            "*Pagamento*",
            ...sale.payments.map(
                (payment) => `${PAYMENT_METHOD_LABELS[payment.method]}: ${money(payment.amount)}`,
            ),
        )
    }

    if (sale.balance > 0) lines.push(`Falta pagar: ${money(sale.balance)}`)

    lines.push(
        "",
        `Troca ou devolução até ${returnDeadline(sale).toLocaleDateString("pt-BR")} (${RETURN_DAYS} dias), com este recibo.`,
        "Obrigado pela preferência!",
    )

    return lines.join("\n")
}

// Copies to the clipboard. The modern API only works on https/localhost, so there is a fallback
// for the system opened by the local network address.
export async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text)
        return true
    } catch {
        const area = document.createElement("textarea")
        area.value = text
        area.style.position = "fixed"
        area.style.opacity = "0"
        document.body.appendChild(area)
        area.select()

        try {
            return document.execCommand("copy")
        } catch {
            return false
        } finally {
            document.body.removeChild(area)
        }
    }
}
