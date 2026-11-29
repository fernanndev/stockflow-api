import { formatCurrency } from "../utils/format"

interface ProfitValueProps {
    value: number | null
    // when there is no cost, the profit can't be calculated: offer a shortcut to fill it in
    onMissingCost?: () => void
}

export function ProfitValue({ value, onMissingCost }: ProfitValueProps) {
    if (value === null) {
        if (!onMissingCost) return <span className="text-slate-400">—</span>

        return (
            <button
                type="button"
                onClick={onMissingCost}
                className="text-xs font-medium text-brand-700 underline decoration-dotted underline-offset-2 hover:text-brand-800"
            >
                Informar custo
            </button>
        )
    }

    const tone = value < 0 ? "text-red-600" : "text-emerald-700"

    return <span className={tone}>{formatCurrency(value)}</span>
}
