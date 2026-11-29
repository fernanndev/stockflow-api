import { useRef, useState, type FormEvent, type KeyboardEvent } from "react"

import { createStockMovement } from "../api/stockMovements"

import type { Product, Variation, VariationType } from "../types"

import {
    DEFAULT_VARIATION_NAME,
    groupByFirstType,
    isColorType,
    isTyped,
    optionsLabel,
    type TypeInUse,
} from "../utils/variations"

import { Modal } from "./Modal"
import { OptionDot } from "./OptionDot"

interface BulkStockModalProps {
    product: Product
    types: VariationType[]
    // everything that can receive stock
    variations: Variation[]
    // two types in use (Tamanho x Cor): the quantities go in a grid, like in a spreadsheet
    gridTypes: [TypeInUse, TypeInUse] | null
    onClose: () => void
    // reloads the product without closing (some entries went in, others did not)
    onRefresh: () => Promise<void>
    onDone: (message: string) => Promise<void>
}

const MAX_DIGITS = 6

function findCell(variations: Variation[], rowId: number, columnId: number) {
    return variations.find(
        (variation) =>
            variation.options.some((option) => option.id === rowId) &&
            variation.options.some((option) => option.id === columnId),
    )
}

// Stock of many variations at once: type the quantity of each one and launch everything together
export function BulkStockModal({
    product,
    types,
    variations,
    gridTypes,
    onClose,
    onRefresh,
    onDone,
}: BulkStockModalProps) {
    const formRef = useRef<HTMLFormElement>(null)

    // id -> what was typed (empty = nothing to launch)
    const [quantities, setQuantities] = useState<Record<number, string>>({})
    const [expiration, setExpiration] = useState("")
    const [fillValue, setFillValue] = useState("")
    const [saving, setSaving] = useState(false)
    const [progress, setProgress] = useState(0)
    const [error, setError] = useState<string | null>(null)

    const typed = variations.filter(isTyped)
    const others = variations.filter((variation) => !isTyped(variation))

    const entries = variations
        .map((variation) => ({ variation, amount: Number(quantities[variation.id] ?? 0) }))
        .filter((entry) => Number.isInteger(entry.amount) && entry.amount > 0)
    const totalUnits = entries.reduce((sum, entry) => sum + entry.amount, 0)

    function labelOf(variation: Variation): string {
        if (isTyped(variation)) return optionsLabel(variation)

        return variation.name === DEFAULT_VARIATION_NAME ? product.name : variation.name
    }

    function setQuantity(variationId: number, value: string) {
        setQuantities((current) => ({
            ...current,
            [variationId]: value.replace(/\D/g, "").slice(0, MAX_DIGITS),
        }))
    }

    // fills only the empty ones: what was already typed is kept
    function fillEmpty() {
        const amount = Number(fillValue)

        if (!Number.isInteger(amount) || amount <= 0) return

        setQuantities((current) => {
            const next = { ...current }

            for (const variation of variations) {
                if (!next[variation.id]) next[variation.id] = String(amount)
            }

            return next
        })
    }

    // Enter goes to the next field instead of sending the form: typing a whole grid is just
    // number, Enter, number, Enter...
    function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key !== "Enter") return

        event.preventDefault()

        const inputs = Array.from(
            formRef.current?.querySelectorAll<HTMLInputElement>("input[data-qty]") ?? [],
        )
        const next = inputs[inputs.indexOf(event.currentTarget) + 1]

        next?.focus()
        next?.select()
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault()

        if (entries.length === 0 || saving) return

        setError(null)
        setSaving(true)
        setProgress(0)

        const launched: number[] = []

        for (const { variation, amount } of entries) {
            try {
                await createStockMovement({
                    product_id: product.id,
                    variation_id: variation.id,
                    type: "in",
                    quantity: amount,
                    expiration_date: expiration || undefined,
                })

                launched.push(variation.id)
                setProgress(launched.length)
            } catch {
                // what already went in must not be launched twice if the user tries again
                setQuantities((current) => {
                    const next = { ...current }

                    for (const launchedId of launched) delete next[launchedId]

                    return next
                })
                setSaving(false)
                setError(
                    `${launched.length} de ${entries.length} entradas foram lançadas. Parou em "${labelOf(variation)}". Confira os números e tente de novo: as que já entraram não serão repetidas.`,
                )

                if (launched.length > 0) await onRefresh()
                return
            }
        }

        await onDone(
            `${entries.length} ${entries.length === 1 ? "entrada lançada" : "entradas lançadas"}: +${totalUnits} un. em ${product.name}.`,
        )
    }

    function quantityInput(variation: Variation, className: string) {
        return (
            <input
                value={quantities[variation.id] ?? ""}
                onChange={(event) => setQuantity(variation.id, event.target.value)}
                onKeyDown={handleKeyDown}
                onFocus={(event) => event.currentTarget.select()}
                data-qty
                inputMode="numeric"
                placeholder="0"
                disabled={saving}
                aria-label={`Quantidade de ${labelOf(variation)}`}
                className={className}
            />
        )
    }

    function renderRow(variation: Variation) {
        const colorOption = variation.options.find((option) => isColorType(option.type_name))

        return (
            <li
                key={variation.id}
                className="flex min-h-14 items-center gap-3 border-t border-slate-100 px-3 py-1.5 first:border-t-0"
            >
                {colorOption && (
                    <OptionDot typeName={colorOption.type_name} optionName={colorOption.name} />
                )}
                <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium break-words text-slate-900">
                        {labelOf(variation)}
                    </p>
                    <p className="text-xs text-slate-500">Hoje: {variation.stock_quantity} un.</p>
                </div>
                {quantityInput(
                    variation,
                    "h-11 w-24 shrink-0 rounded-lg border border-slate-300 bg-surface text-center text-lg font-semibold tabular-nums focus:border-brand-600 focus:outline-2 focus:outline-brand-600 disabled:opacity-60",
                )}
            </li>
        )
    }

    const groups = groupByFirstType(typed, types)

    return (
        <Modal
            open
            title="Lançar estoque"
            onClose={saving ? () => undefined : onClose}
            widthClass={gridTypes ? "max-w-4xl" : "max-w-xl"}
        >
            <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
                <p className="text-sm text-slate-600">
                    Digite quantas unidades <strong>entraram</strong> em cada variante de{" "}
                    <strong>{product.name}</strong>. Deixe em branco as que não mudam. Aperte{" "}
                    <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 text-xs">
                        Enter
                    </kbd>{" "}
                    para ir para a próxima.
                </p>

                <div className="flex flex-wrap items-end gap-3 rounded-xl bg-slate-50 p-3">
                    <div>
                        <label htmlFor="bulk-fill" className="ui-label">
                            Preencher as vazias com
                        </label>
                        <input
                            id="bulk-fill"
                            value={fillValue}
                            onChange={(event) =>
                                setFillValue(event.target.value.replace(/\D/g, "").slice(0, MAX_DIGITS))
                            }
                            onKeyDown={(event) => {
                                if (event.key === "Enter") {
                                    event.preventDefault()
                                    fillEmpty()
                                }
                            }}
                            inputMode="numeric"
                            placeholder="Ex.: 5"
                            className="ui-input w-28"
                        />
                    </div>
                    <button
                        type="button"
                        onClick={fillEmpty}
                        disabled={saving || Number(fillValue) <= 0}
                        className="btn btn-secondary"
                    >
                        Preencher
                    </button>
                    <button
                        type="button"
                        onClick={() => setQuantities({})}
                        disabled={saving || entries.length === 0}
                        className="btn btn-ghost"
                    >
                        Limpar tudo
                    </button>
                </div>

                {gridTypes && typed.length > 0 ? (
                    <div className="max-h-[50vh] overflow-auto rounded-xl border border-slate-200 bg-surface">
                        <table className="w-full border-separate border-spacing-0 text-sm">
                            <thead>
                                <tr>
                                    <th className="sticky top-0 left-0 z-20 border-r border-b border-slate-100 bg-slate-50 px-3 py-2 text-left text-xs font-semibold whitespace-nowrap text-slate-600">
                                        {gridTypes[0].name} \ {gridTypes[1].name}
                                    </th>
                                    {gridTypes[1].options.map((column) => (
                                        <th
                                            key={column.id}
                                            className="sticky top-0 z-10 border-r border-b border-slate-100 bg-slate-50 px-2.5 py-2 text-xs font-semibold whitespace-nowrap text-slate-600"
                                        >
                                            <span className="inline-flex items-center gap-1.5">
                                                <OptionDot
                                                    typeName={gridTypes[1].name}
                                                    optionName={column.name}
                                                />
                                                {column.name}
                                            </span>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {gridTypes[0].options.map((row) => (
                                    <tr key={row.id}>
                                        <th
                                            scope="row"
                                            className="sticky left-0 z-10 border-r border-b border-slate-100 bg-slate-50 px-3 text-left font-semibold whitespace-nowrap text-slate-800"
                                        >
                                            <span className="inline-flex items-center gap-1.5">
                                                <OptionDot
                                                    typeName={gridTypes[0].name}
                                                    optionName={row.name}
                                                />
                                                {row.name}
                                            </span>
                                        </th>
                                        {gridTypes[1].options.map((column) => {
                                            const cell = findCell(typed, row.id, column.id)

                                            return (
                                                <td
                                                    key={column.id}
                                                    className="border-r border-b border-slate-100 p-0 text-center"
                                                >
                                                    {cell ? (
                                                        <div className="flex flex-col items-center py-1">
                                                            {quantityInput(
                                                                cell,
                                                                "h-10 w-20 rounded-lg border border-slate-300 bg-surface text-center text-base font-semibold tabular-nums focus:border-brand-600 focus:outline-2 focus:outline-brand-600 disabled:opacity-60",
                                                            )}
                                                            <span className="mt-0.5 text-[11px] text-slate-400">
                                                                hoje {cell.stock_quantity}
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <span className="flex h-14 items-center justify-center text-slate-300">
                                                            –
                                                        </span>
                                                    )}
                                                </td>
                                            )
                                        })}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="max-h-[50vh] space-y-3 overflow-y-auto">
                        {groups.map((group) => (
                            <section
                                key={group.option.id}
                                className="overflow-hidden rounded-xl border border-slate-200 bg-surface"
                            >
                                {groups.length > 1 && (
                                    <h3 className="border-b border-slate-100 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800">
                                        {group.option.type_name} {group.option.name}
                                    </h3>
                                )}
                                <ul>{group.variations.map(renderRow)}</ul>
                            </section>
                        ))}
                    </div>
                )}

                {others.length > 0 && (
                    <section className="overflow-hidden rounded-xl border border-slate-200 bg-surface">
                        {typed.length > 0 && (
                            <h3 className="border-b border-slate-100 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800">
                                Sem tipo
                            </h3>
                        )}
                        <ul>{others.map(renderRow)}</ul>
                    </section>
                )}

                <div>
                    <label htmlFor="bulk-expiration" className="ui-label">
                        Validade do lote (opcional)
                    </label>
                    <input
                        id="bulk-expiration"
                        type="date"
                        value={expiration}
                        onChange={(event) => setExpiration(event.target.value)}
                        disabled={saving}
                        className="ui-input w-full sm:w-56"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                        Vale para todas as entradas que você lançar agora.
                    </p>
                </div>

                {error && (
                    <p role="alert" className="text-sm text-red-600">
                        {error}
                    </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <p className="text-sm text-slate-600">
                        {entries.length === 0 ? (
                            "Nada para lançar ainda"
                        ) : (
                            <>
                                <strong>
                                    {entries.length} {entries.length === 1 ? "variante" : "variantes"}
                                </strong>{" "}
                                · +{totalUnits} un.
                            </>
                        )}
                    </p>
                    <div className="flex gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={saving}
                            className="btn btn-ghost"
                        >
                            Cancelar
                        </button>
                        <button
                            type="submit"
                            disabled={saving || entries.length === 0}
                            className="btn btn-primary"
                        >
                            {saving
                                ? `Lançando ${progress} de ${entries.length}…`
                                : `Lançar ${totalUnits > 0 ? `+${totalUnits} un.` : "estoque"}`}
                        </button>
                    </div>
                </div>
            </form>
        </Modal>
    )
}
