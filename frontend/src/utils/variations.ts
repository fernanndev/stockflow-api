import type { GenerationGroups } from "../api/variations"
import type { Product, Variation, VariationOptionRef, VariationType } from "../types"

import { normalizeText } from "./format"

// the variation every product has until it gets real ones
export const DEFAULT_VARIATION_NAME = "Padrão"

// the most variations the screen accepts to create at once (the API stops at 300)
export const SOFT_LIMIT = 60
export const HARD_LIMIT = 200

export function isTyped(variation: Variation): boolean {
    return variation.options.length > 0
}

// old variations typed by hand ("G Preta") that can still be converted
export function isLegacy(variation: Variation): boolean {
    return !isTyped(variation) && variation.name !== DEFAULT_VARIATION_NAME
}

export function hasTypedVariations(product: Product): boolean {
    return product.variations.some(isTyped)
}

// a product without real variations: only the default one
export function hasNoVariations(product: Product): boolean {
    return product.variations.every(
        (variation) => !isTyped(variation) && variation.name === DEFAULT_VARIATION_NAME,
    )
}

// what can receive stock: the real variations (the empty default one only gets in the way)
export function stockTargets(product: Product): Variation[] {
    const hasTyped = product.variations.some(isTyped)

    return product.variations.filter(
        (variation) =>
            isTyped(variation) ||
            !hasTyped ||
            variation.name !== DEFAULT_VARIATION_NAME ||
            variation.stock_quantity > 0,
    )
}

// "Tamanho G · Cor Preta"
export function optionsLabel(variation: Variation): string {
    return variation.options.map((option) => `${option.type_name} ${option.name}`).join(" · ")
}

export interface TypeInUse {
    id: number
    name: string
    // options used by the product, in the order the store sorted them
    options: VariationOptionRef[]
}

// where an option sits in its type (the user can reorder them); unknown ones go last
function optionPosition(types: VariationType[], typeId: number, optionId: number): number {
    const type = types.find((item) => item.id === typeId)
    const found = type?.options.findIndex((option) => option.id === optionId) ?? -1

    return found === -1 ? Number.MAX_SAFE_INTEGER : found
}

export function sortOptions(types: VariationType[], options: VariationOptionRef[]) {
    return [...options].sort(
        (a, b) =>
            optionPosition(types, a.type_id, a.id) - optionPosition(types, b.type_id, b.id) ||
            a.id - b.id,
    )
}

// the types the variations of a product are made of, created-first first (same order as the names)
export function typesInUse(variations: Variation[], types: VariationType[]): TypeInUse[] {
    const byType = new Map<number, TypeInUse>()

    for (const variation of variations) {
        for (const option of variation.options) {
            const entry = byType.get(option.type_id) ?? {
                id: option.type_id,
                name: option.type_name,
                options: [],
            }

            if (!entry.options.some((item) => item.id === option.id)) entry.options.push(option)

            byType.set(option.type_id, entry)
        }
    }

    return [...byType.values()]
        .sort((a, b) => a.id - b.id)
        .map((entry) => ({ ...entry, options: sortOptions(types, entry.options) }))
}

export interface VariationGroup {
    option: VariationOptionRef
    variations: Variation[]
}

// groups by the option of the first type (Tamanho P, Tamanho M...): how people look for stock
export function groupByFirstType(variations: Variation[], types: VariationType[]): VariationGroup[] {
    const groups = new Map<number, VariationGroup>()

    for (const variation of variations) {
        const first = variation.options[0]

        if (!first) continue

        const group = groups.get(first.id) ?? { option: first, variations: [] }
        group.variations.push(variation)
        groups.set(first.id, group)
    }

    const order = sortOptions(
        types,
        [...groups.values()].map((group) => group.option),
    )

    return order.map((option) => groups.get(option.id)!)
}

// "G preta", "preta g" and "G / Preta" all find the variation "G / Preta"
export function variationMatches(variation: Variation, search: string): boolean {
    const tokens = normalizeText(search).split(/\s+/).filter(Boolean)

    if (tokens.length === 0) return true

    const text = normalizeText(`${variation.name} ${variation.barcode ?? ""}`)

    return tokens.every((token) => text.includes(token))
}

export function totalStock(variations: Variation[]): number {
    return variations.reduce((sum, variation) => sum + variation.stock_quantity, 0)
}

// colors the screen can paint a dot with; any other option name gets no dot
const SWATCHES: Record<string, string> = {
    rosa: "#f9a8d4",
    pink: "#ec4899",
    azul: "#60a5fa",
    marinho: "#1e3a8a",
    "azul marinho": "#1e3a8a",
    preta: "#111827",
    preto: "#111827",
    branca: "#ffffff",
    branco: "#ffffff",
    off: "#f3eee3",
    "off white": "#f3eee3",
    roxo: "#7c3aed",
    roxa: "#7c3aed",
    lilas: "#c4b5fd",
    verde: "#16a34a",
    vermelho: "#dc2626",
    vermelha: "#dc2626",
    amarelo: "#facc15",
    amarela: "#facc15",
    laranja: "#f97316",
    cinza: "#9ca3af",
    marrom: "#92400e",
    telha: "#c2410c",
    bege: "#e7d9bf",
    nude: "#e8c9b0",
    vinho: "#7f1d1d",
    dourado: "#d4a017",
    prata: "#cbd5e1",
}

export function isColorType(typeName: string): boolean {
    const name = normalizeText(typeName)

    return name === "cor" || name === "cores"
}

// "Tamanho 3 × Cor 2", or, when each size has its own colors, "Tamanho 3, cada um com sua Cor"
export function describeGroups(groups: GenerationGroups, types: VariationType[]): string {
    const nameOf = (typeId: number) => types.find((type) => type.id === typeId)?.name ?? "Tipo"
    const first = groups[0]

    if (!first) return ""

    if (groups.length === 1) {
        return first.map((item) => `${nameOf(item.type_id)} ${item.option_ids.length}`).join(" × ")
    }

    const rows = new Set(groups.map((group) => group[0].option_ids[0])).size

    return `${nameOf(first[0].type_id)} ${rows}, cada um com sua ${nameOf(first[1].type_id)}`
}

// "Preto" typed inside Tamanho is almost always a mistake: colors belong to their own type
export function looksLikeColor(optionName: string): boolean {
    return normalizeText(optionName) in SWATCHES
}

export function swatchColor(typeName: string, optionName: string): string | null {
    if (!isColorType(typeName)) return null

    return SWATCHES[normalizeText(optionName)] ?? null
}
