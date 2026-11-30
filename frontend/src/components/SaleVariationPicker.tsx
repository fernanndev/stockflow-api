import { useState } from "react"

import type { Product, Variation, VariationType } from "../types"

import { cardPriceOf } from "../utils/cardPrice"
import { formatCurrency } from "../utils/format"
import {
    DEFAULT_VARIATION_NAME,
    isTyped,
    optionsLabel,
    typesInUse,
} from "../utils/variations"

import { Modal } from "./Modal"
import { OptionDot } from "./OptionDot"

interface SaleVariationPickerProps {
    product: Product
    types: VariationType[]
    // units of each variation already in the sale (variation id -> quantity)
    inSale: Map<number, number>
    onAdd: (variationId: number) => void
    onClose: () => void
}

// "Tamanho G, depois Cor Preta": two taps, and the combinations without stock cannot be picked
export function SaleVariationPicker({
    product,
    types,
    inSale,
    onAdd,
    onClose,
}: SaleVariationPickerProps) {
    // type id -> option id chosen so far
    const [choice, setChoice] = useState<Record<number, number>>({})

    const free = (variation: Variation) =>
        variation.stock_quantity - (inSale.get(variation.id) ?? 0)

    const typed = product.variations.filter(isTyped)
    const used = typesInUse(typed, types)
    // old, hand-typed variations (and the default one) that still have stock to sell
    const others = product.variations.filter(
        (variation) =>
            !isTyped(variation) &&
            free(variation) > 0 &&
            (variation.name !== DEFAULT_VARIATION_NAME || typed.length === 0),
    )

    // an option can be picked when some combination with it, and with what is already
    // chosen for the other types, still has stock
    function available(typeId: number, optionId: number): boolean {
        return typed.some(
            (variation) =>
                free(variation) > 0 &&
                variation.options.some((option) => option.id === optionId) &&
                used.every(
                    (type) =>
                        type.id === typeId ||
                        choice[type.id] === undefined ||
                        variation.options.some((option) => option.id === choice[type.id]),
                ),
        )
    }

    const chosenIds = Object.values(choice)
    const complete = used.length > 0 && used.every((type) => choice[type.id] !== undefined)
    const resolved = complete
        ? typed.find(
              (variation) =>
                  variation.options.length === chosenIds.length &&
                  chosenIds.every((id) => variation.options.some((option) => option.id === id)),
          )
        : undefined

    function toggle(typeId: number, optionId: number) {
        setChoice((current) => {
            const next = { ...current }

            if (next[typeId] === optionId) {
                delete next[typeId]
            } else {
                next[typeId] = optionId
            }

            return next
        })
    }

    return (
        <Modal open title={product.name} onClose={onClose} widthClass="max-w-md">
            <p className="-mt-2 mb-4 text-sm text-slate-500">
                {formatCurrency(product.price)} · cartão {formatCurrency(cardPriceOf(product))}
            </p>

            <div className="space-y-5">
                {used.map((type, index) => (
                    <div key={type.id}>
                        <p className="mb-2 text-sm font-medium text-slate-700">
                            {index + 1}. {type.name}
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {type.options.map((option) => {
                                const on = choice[type.id] === option.id
                                const can = available(type.id, option.id)

                                return (
                                    <button
                                        key={option.id}
                                        type="button"
                                        aria-pressed={on}
                                        disabled={!can && !on}
                                        onClick={() => toggle(type.id, option.id)}
                                        className={`inline-flex min-h-11 min-w-14 items-center justify-center gap-1.5 rounded-full border px-4 text-sm font-medium transition disabled:cursor-not-allowed disabled:text-slate-400 disabled:line-through disabled:opacity-60 ${
                                            on
                                                ? "border-brand-700 bg-brand-700 text-white"
                                                : "border-slate-300 bg-surface text-slate-700 hover:border-slate-400"
                                        }`}
                                    >
                                        <OptionDot
                                            typeName={type.name}
                                            optionName={option.name}
                                        />
                                        {option.name}
                                    </button>
                                )
                            })}
                        </div>
                    </div>
                ))}

                {resolved && (
                    <p className="rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm text-slate-800">
                        <strong>{optionsLabel(resolved)}</strong> · {free(resolved)} em estoque
                    </p>
                )}

                {others.length > 0 && (
                    <div>
                        <p className="mb-2 text-sm font-medium text-slate-700">
                            {used.length > 0 ? "Outras variações" : "Variações"}
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                            {others.map((variation) => (
                                <button
                                    key={variation.id}
                                    type="button"
                                    onClick={() => onAdd(variation.id)}
                                    className="rounded-lg border border-slate-300 px-2 py-2 text-center text-sm font-medium leading-tight transition hover:border-brand-600 hover:bg-brand-50"
                                >
                                    <span className="block truncate">{variation.name}</span>
                                    <span className="block text-xs font-normal text-slate-500">
                                        {free(variation)} un
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <span className="text-sm text-slate-500">
                        {resolved ? "1 un." : used.length > 0 ? "Escolha as opções" : ""}
                    </span>
                    <button
                        type="button"
                        disabled={!resolved}
                        onClick={() => resolved && onAdd(resolved.id)}
                        className="btn btn-primary"
                    >
                        Adicionar à venda
                    </button>
                </div>
            </div>
        </Modal>
    )
}
