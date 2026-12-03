import type { LoyaltyProgress } from "../types"
import { formatCurrency } from "./format"

// "3 de 5 compras" or "R$ 120,00 de R$ 500,00"
export function loyaltyProgressText(loyalty: LoyaltyProgress): string {
    if (loyalty.mode === "purchases") {
        return `${loyalty.current} de ${loyalty.threshold} compras`
    }

    return `${formatCurrency(loyalty.current)} de ${formatCurrency(loyalty.threshold)}`
}

// 0 to 100, for the progress bar
export function loyaltyPercentDone(loyalty: LoyaltyProgress): number {
    if (loyalty.threshold <= 0) return 0

    return Math.min(100, Math.round((loyalty.current / loyalty.threshold) * 100))
}
