import { useState, type FormEvent } from "react"

import { createStockMovement } from "../api/stockMovements"

import type { Product, Variation } from "../types"

import { DEFAULT_VARIATION_NAME, optionsLabel } from "../utils/variations"

import { Modal } from "./Modal"

interface VariantEntryModalProps {
    product: Product
    variation: Variation
    onClose: () => void
    onDone: (message: string) => Promise<void>
}

const QUICK_AMOUNTS = [1, 5, 10, 20]

export function VariantEntryModal({ product, variation, onClose, onDone }: VariantEntryModalProps) {
    const [quantity, setQuantity] = useState("1")
    const [expiration, setExpiration] = useState("")
    const [error, setError] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)

    const amount = Number(quantity)
    const valid = quantity !== "" && Number.isInteger(amount) && amount > 0

    const label =
        variation.options.length > 0
            ? optionsLabel(variation)
            : variation.name === DEFAULT_VARIATION_NAME
              ? product.name
              : variation.name

    function change(delta: number) {
        const next = Math.max(1, (valid ? amount : 0) + delta)
        setQuantity(String(next))
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault()
        setError(null)

        if (!valid) {
            setError("Informe uma quantidade inteira maior que zero.")
            return
        }

        setSaving(true)

        try {
            await createStockMovement({
                product_id: product.id,
                variation_id: variation.id,
                type: "in",
                quantity: amount,
                expiration_date: expiration || undefined,
            })
            await onDone(`+${amount} un. em ${label}.`)
        } catch {
            setSaving(false)
            setError("Não foi possível lançar a entrada.")
        }
    }

    return (
        <Modal open title="Entrada de estoque" onClose={onClose} widthClass="max-w-md">
            <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                    <p className="text-base font-semibold text-slate-900">{label}</p>
                    <p className="text-sm text-slate-500">
                        Estoque hoje: {variation.stock_quantity} un.
                    </p>
                </div>

                <div className="flex flex-col items-center gap-4">
                    <div className="inline-flex items-center overflow-hidden rounded-xl border border-slate-300">
                        <button
                            type="button"
                            onClick={() => change(-1)}
                            aria-label="Menos"
                            className="h-12 w-14 text-2xl text-slate-700 hover:bg-slate-50"
                        >
                            −
                        </button>
                        <input
                            value={quantity}
                            onChange={(event) => setQuantity(event.target.value.replace(/\D/g, ""))}
                            inputMode="numeric"
                            aria-label="Quantidade"
                            className="h-12 w-20 border-x border-slate-300 text-center text-2xl font-bold tabular-nums focus:outline-none"
                        />
                        <button
                            type="button"
                            onClick={() => change(1)}
                            aria-label="Mais"
                            className="h-12 w-14 text-2xl text-slate-700 hover:bg-slate-50"
                        >
                            +
                        </button>
                    </div>

                    <div className="flex flex-wrap justify-center gap-2">
                        {QUICK_AMOUNTS.map((value) => (
                            <button
                                key={value}
                                type="button"
                                onClick={() => setQuantity(String(value))}
                                className="btn btn-secondary btn-sm"
                            >
                                {value}
                            </button>
                        ))}
                    </div>
                </div>

                <div>
                    <label htmlFor="entry-expiration" className="ui-label">
                        Validade do lote (opcional)
                    </label>
                    <input
                        id="entry-expiration"
                        type="date"
                        value={expiration}
                        onChange={(event) => setExpiration(event.target.value)}
                        className="ui-input w-full"
                    />
                </div>

                {error && (
                    <p role="alert" className="text-sm text-red-600">
                        {error}
                    </p>
                )}

                <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                    <button type="button" onClick={onClose} className="btn btn-ghost">
                        Cancelar
                    </button>
                    <button type="submit" disabled={saving || !valid} className="btn btn-primary">
                        Lançar {valid ? amount : ""} un.
                    </button>
                </div>
            </form>
        </Modal>
    )
}
