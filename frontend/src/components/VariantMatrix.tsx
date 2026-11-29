import type { Variation } from "../types"
import { totalStock, type TypeInUse } from "../utils/variations"

import { OptionDot } from "./OptionDot"

interface VariantMatrixProps {
    // every typed variation of the product (the totals count all of them)
    all: Variation[]
    // the ones the search and the filters let through
    visible: Variation[]
    rowType: TypeInUse
    columnType: TypeInUse
    onEntry: (variation: Variation) => void
}

function findCell(all: Variation[], rowId: number, columnId: number): Variation | undefined {
    return all.find(
        (variation) =>
            variation.options.some((option) => option.id === rowId) &&
            variation.options.some((option) => option.id === columnId),
    )
}

// Tamanho x Cor at a glance: tap a number to add stock
export function VariantMatrix({ all, visible, rowType, columnType, onEntry }: VariantMatrixProps) {
    const visibleIds = new Set(visible.map((variation) => variation.id))

    const rows = rowType.options.filter((row) =>
        visible.some((variation) => variation.options.some((option) => option.id === row.id)),
    )
    const columns = columnType.options.filter((column) =>
        visible.some((variation) => variation.options.some((option) => option.id === column.id)),
    )

    const rowTotal = (rowId: number) =>
        totalStock(all.filter((variation) => variation.options.some((option) => option.id === rowId)))
    const columnTotal = (columnId: number) =>
        totalStock(
            all.filter((variation) => variation.options.some((option) => option.id === columnId)),
        )

    return (
        <div>
            <div className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-surface">
                <table className="w-full border-separate border-spacing-0 text-sm">
                    <thead>
                        <tr>
                            <th className="sticky top-0 left-0 z-20 border-r border-b border-slate-100 bg-slate-50 px-3 py-2 text-left text-xs font-semibold whitespace-nowrap text-slate-600">
                                {rowType.name} \ {columnType.name}
                            </th>
                            {columns.map((column) => (
                                <th
                                    key={column.id}
                                    className="sticky top-0 z-10 border-r border-b border-slate-100 bg-slate-50 px-2.5 py-2 text-xs font-semibold whitespace-nowrap text-slate-600"
                                >
                                    <span className="inline-flex items-center justify-center gap-1.5">
                                        <OptionDot
                                            typeName={columnType.name}
                                            optionName={column.name}
                                        />
                                        {column.name}
                                    </span>
                                </th>
                            ))}
                            <th className="sticky top-0 z-10 border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                                Total
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => (
                            <tr key={row.id}>
                                <th
                                    scope="row"
                                    className="sticky left-0 z-10 border-r border-b border-slate-100 bg-slate-50 px-3 text-left font-semibold whitespace-nowrap text-slate-800"
                                >
                                    <span className="inline-flex items-center gap-1.5">
                                        <OptionDot typeName={rowType.name} optionName={row.name} />
                                        {row.name}
                                    </span>
                                </th>
                                {columns.map((column) => {
                                    const cell = findCell(all, row.id, column.id)
                                    const shown = cell !== undefined && visibleIds.has(cell.id)

                                    return (
                                        <td
                                            key={column.id}
                                            className="border-r border-b border-slate-100 p-0 text-center"
                                        >
                                            {shown ? (
                                                <button
                                                    type="button"
                                                    onClick={() => onEntry(cell)}
                                                    aria-label={`${row.name} ${column.name}: ${cell.stock_quantity} un. Lançar entrada`}
                                                    className={`h-12 w-full min-w-16 text-[15px] font-semibold tabular-nums transition hover:bg-brand-50 hover:outline-2 hover:-outline-offset-2 hover:outline-brand-600 ${
                                                        cell.stock_quantity === 0
                                                            ? "bg-red-50 text-red-700"
                                                            : "text-slate-900"
                                                    }`}
                                                >
                                                    {cell.stock_quantity}
                                                </button>
                                            ) : (
                                                <span className="flex h-12 items-center justify-center text-slate-300">
                                                    –
                                                </span>
                                            )}
                                        </td>
                                    )
                                })}
                                <td className="border-b border-slate-100 px-3 text-center font-semibold text-slate-500 tabular-nums">
                                    {rowTotal(row.id)}
                                </td>
                            </tr>
                        ))}
                        <tr>
                            <th
                                scope="row"
                                className="sticky left-0 z-10 border-r border-slate-100 bg-slate-50 px-3 py-2.5 text-left font-semibold text-slate-800"
                            >
                                Total
                            </th>
                            {columns.map((column) => (
                                <td
                                    key={column.id}
                                    className="border-r border-slate-100 px-2.5 text-center font-semibold text-slate-500 tabular-nums"
                                >
                                    {columnTotal(column.id)}
                                </td>
                            ))}
                            <td className="px-3 text-center font-semibold text-slate-900 tabular-nums">
                                {totalStock(all)}
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <p className="mt-2 text-xs text-slate-500">
                Toque num número para lançar entrada. Vermelho = sem estoque.
            </p>
        </div>
    )
}
