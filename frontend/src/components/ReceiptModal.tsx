import { useState } from "react"
import { useStore } from "../context/storeContext"
import type { Sale } from "../types"
import { formatCurrency } from "../utils/format"
import { getImageUrl } from "../utils/image"
import { RETURN_DAYS, copyText, receiptText, returnDeadline } from "../utils/receipt"
import { PAYMENT_METHOD_LABELS, formatPhone, whatsappLink } from "../utils/sales"
import { Modal } from "./Modal"

interface ReceiptModalProps {
    sale: Sale
    onClose: () => void
}

function WhatsAppIcon() {
    return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
            <path d="M12.04 2a9.9 9.9 0 0 0-8.43 15.1L2 22l5.04-1.32A9.9 9.9 0 1 0 12.04 2Zm0 1.8a8.1 8.1 0 1 1-4.13 15.06l-.3-.18-2.99.78.8-2.91-.2-.31A8.1 8.1 0 0 1 12.04 3.8Zm-3.2 3.9c-.17 0-.45.06-.69.32-.24.26-.9.88-.9 2.14s.92 2.47 1.05 2.64c.13.17 1.8 2.88 4.45 3.92 2.2.87 2.65.7 3.13.65.48-.04 1.54-.63 1.76-1.24.22-.6.22-1.13.15-1.24-.06-.1-.24-.17-.5-.3-.27-.13-1.54-.76-1.78-.85-.24-.09-.41-.13-.59.13-.17.26-.68.85-.83 1.02-.15.17-.3.2-.57.07-.26-.13-1.1-.4-2.1-1.3-.77-.69-1.3-1.55-1.45-1.8-.15-.27-.02-.4.11-.53.12-.12.26-.3.4-.46.13-.15.17-.26.26-.44.09-.17.04-.33-.02-.46-.07-.13-.58-1.4-.8-1.92-.2-.5-.42-.43-.58-.44h-.5Z" />
        </svg>
    )
}

function Line({ left, right, className = "" }: { left: string; right: string; className?: string }) {
    return (
        <div className={`flex justify-between gap-3 text-sm ${className}`}>
            <span>{left}</span>
            <span className="shrink-0 tabular-nums">{right}</span>
        </div>
    )
}

// The receipt the seller shows, copies or sends to the customer. No cost, no profit.
export function ReceiptModal({ sale, onClose }: ReceiptModalProps) {
    const { store } = useStore()
    const [copied, setCopied] = useState<"yes" | "no" | null>(null)

    const logoUrl = getImageUrl(store.logo_url)
    const text = receiptText(sale, store.name)
    const when = new Date(sale.created_at)

    async function handleCopy() {
        setCopied((await copyText(text)) ? "yes" : "no")
        setTimeout(() => setCopied(null), 2500)
    }

    return (
        <Modal open title="Recibo" onClose={onClose} widthClass="max-w-md">
            <div className="space-y-4">
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-slate-900">
                    <div className="flex flex-col items-center gap-1 text-center">
                        {logoUrl && (
                            <img src={logoUrl} alt="" className="h-14 max-w-[10rem] object-contain" />
                        )}
                        <p className="text-lg font-bold tracking-tight">{store.name}</p>
                        <p className="text-xs text-slate-500">
                            Recibo da compra #{sale.id} · {when.toLocaleDateString("pt-BR")} às{" "}
                            {when.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                        </p>
                    </div>

                    {sale.customer_name && (
                        <p className="border-t border-dashed border-slate-300 pt-3 text-sm">
                            <span className="text-slate-500">Cliente: </span>
                            <span className="font-medium">{sale.customer_name}</span>
                        </p>
                    )}

                    <ul className="space-y-1.5 border-t border-dashed border-slate-300 pt-3">
                        {sale.items.map((item) => (
                            <li key={item.id}>
                                <Line
                                    left={`${item.quantity}x ${item.product_name}${
                                        item.variation_name !== "Padrão"
                                            ? ` (${item.variation_name})`
                                            : ""
                                    }`}
                                    right={
                                        item.is_gift
                                            ? "brinde"
                                            : formatCurrency(item.unit_price * item.quantity)
                                    }
                                />
                            </li>
                        ))}
                    </ul>

                    <div className="space-y-1 border-t border-dashed border-slate-300 pt-3">
                        {sale.discount > 0 && (
                            <>
                                <Line left="Subtotal" right={formatCurrency(sale.subtotal)} />
                                <Line
                                    left="Desconto"
                                    right={`− ${formatCurrency(sale.discount)}`}
                                    className="text-emerald-700"
                                />
                            </>
                        )}
                        <Line
                            left="Total"
                            right={formatCurrency(sale.total)}
                            className="text-base font-bold"
                        />
                    </div>

                    {sale.payments.length > 0 && (
                        <div className="space-y-1 border-t border-dashed border-slate-300 pt-3">
                            {sale.payments.map((payment) => (
                                <Line
                                    key={payment.id}
                                    left={PAYMENT_METHOD_LABELS[payment.method]}
                                    right={formatCurrency(payment.amount)}
                                />
                            ))}
                            {sale.balance > 0 && (
                                <Line
                                    left="Falta pagar"
                                    right={formatCurrency(sale.balance)}
                                    className="font-medium text-amber-700"
                                />
                            )}
                        </div>
                    )}

                    {sale.payments.length === 0 && sale.balance > 0 && (
                        <Line
                            left="Falta pagar"
                            right={formatCurrency(sale.balance)}
                            className="border-t border-dashed border-slate-300 pt-3 font-medium text-amber-700"
                        />
                    )}

                    <p className="border-t border-dashed border-slate-300 pt-3 text-center text-xs text-slate-600">
                        Troca ou devolução até{" "}
                        <strong>{returnDeadline(sale).toLocaleDateString("pt-BR")}</strong> (
                        {RETURN_DAYS} dias), com este recibo.
                        <br />
                        Obrigado pela preferência!
                    </p>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                    <button type="button" onClick={handleCopy} className="btn btn-secondary">
                        {copied === "yes"
                            ? "Copiado!"
                            : copied === "no"
                              ? "Não foi possível copiar"
                              : "Copiar recibo"}
                    </button>

                    {sale.customer_phone && (
                        <a
                            href={whatsappLink(sale.customer_phone, text)}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-primary gap-2"
                        >
                            <WhatsAppIcon />
                            Enviar no WhatsApp
                        </a>
                    )}
                </div>

                <p className="text-xs text-slate-500">
                    {sale.customer_phone
                        ? `O WhatsApp abre a conversa com ${formatPhone(sale.customer_phone)} e a mensagem já pronta.`
                        : "Para enviar, copie o recibo e cole no WhatsApp do cliente, ou tire um print desta tela. Cadastre o telefone do cliente para enviar com um clique."}
                </p>

                <div className="flex justify-end">
                    <button type="button" onClick={onClose} className="btn btn-ghost">
                        Fechar
                    </button>
                </div>
            </div>
        </Modal>
    )
}
