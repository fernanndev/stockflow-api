import type { Product } from "../types"

// What the card machine takes, added on top of the cash price. The owners always use the same
// percentage, so it lives here (one place to change) instead of in a per-store setting.
export const CARD_SURCHARGE_PERCENT = 7

// Cash price + the surcharge, rounded to the nearest whole real (up or down) so the price tag
// has no cents. Never below the cash price itself. Integer math: no floating point surprises.
export function automaticCardPrice(price: number): number {
    const cents = Math.round(price * 100)

    if (!Number.isFinite(cents) || cents <= 0) return 0

    const rounded = Math.floor((cents * (100 + CARD_SURCHARGE_PERCENT) + 5000) / 10000)

    return Math.max(rounded, Math.ceil(cents / 100))
}

// An empty card price on the product means "automatic": it follows the cash price
export function isManualCardPrice(product: Product): boolean {
    return product.card_price !== null && product.card_price !== undefined
}

export function cardPriceOf(product: Product): number {
    return isManualCardPrice(product) ? (product.card_price as number) : automaticCardPrice(product.price)
}

// The card price of one unit sold at `unitPrice`. The seller can change the price of a line in
// the sale: then the card price keeps the same proportion, still in whole reais.
export function cardUnitPrice(product: Product, unitPrice: number): number {
    if (Math.round(unitPrice * 100) === Math.round(product.price * 100)) return cardPriceOf(product)

    if (product.price <= 0) return automaticCardPrice(unitPrice)

    const cents = Math.round(unitPrice * 100)
    const proportional = Math.round((unitPrice * cardPriceOf(product)) / product.price)

    return Math.max(proportional, Math.ceil(cents / 100))
}
