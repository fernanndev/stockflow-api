import { api } from "./client"
import type {
    ConversionResult,
    ConversionSuggestion,
    GenerationPreview,
    GenerationResult,
    Lot,
    Variation,
} from "../types"

export interface VariationInput {
    name: string
    // omitted = keep the current barcode; null clears it
    barcode?: string | null
}

export async function createVariation(
    productId: number,
    name: string,
    barcode: string | null = null,
): Promise<Variation> {
    const response = await api.post<Variation>(`/products/${productId}/variations`, {
        name,
        barcode,
    })

    return response.data
}

export async function updateVariation(id: number, data: VariationInput): Promise<Variation> {
    const response = await api.put<Variation>(`/variations/${id}`, data)
    return response.data
}

export async function deleteVariation(id: number): Promise<void> {
    await api.delete(`/variations/${id}`)
}

export async function updateLot(
    id: number,
    data: { expiration_date: string | null; quantity: number },
): Promise<Lot> {
    const response = await api.put<Lot>(`/lots/${id}`, data)
    return response.data
}

// the options chosen for one type: every one of them is combined with the other types
export interface GenerationSelection {
    type_id: number
    option_ids: number[]
}

// One group is one request: every combination of its selection. Several groups are used when
// each option of the first type has its own options of the second one (size P comes in Preta
// and Branca, size M only in Preta): the API always combines everything inside a request.
export type GenerationGroups = GenerationSelection[][]

export function countCombinations(groups: GenerationGroups): number {
    return groups.reduce(
        (sum, group) => sum + group.reduce((total, item) => total * item.option_ids.length, 1),
        0,
    )
}

export async function previewGeneration(
    productId: number,
    types: GenerationSelection[],
): Promise<GenerationPreview> {
    const response = await api.post<GenerationPreview>(
        `/products/${productId}/variations/generate/preview`,
        { types },
    )

    return response.data
}

export async function generateVariations(
    productId: number,
    types: GenerationSelection[],
): Promise<GenerationResult> {
    const response = await api.post<GenerationResult>(
        `/products/${productId}/variations/generate`,
        { types },
    )

    return response.data
}

export async function previewGroups(
    productId: number,
    groups: GenerationGroups,
): Promise<GenerationPreview> {
    const results = await Promise.all(groups.map((group) => previewGeneration(productId, group)))

    return {
        total: results.reduce((sum, item) => sum + item.total, 0),
        to_create: results.reduce((sum, item) => sum + item.to_create, 0),
        existing: results.reduce((sum, item) => sum + item.existing, 0),
        removes_default: results.some((item) => item.removes_default),
        variations: results.flatMap((item) => item.variations),
    }
}

// one after the other: the first request is the one that removes the empty "Padrão"
export async function generateGroups(
    productId: number,
    groups: GenerationGroups,
): Promise<GenerationResult> {
    const total: GenerationResult = {
        created: 0,
        skipped: 0,
        removed_default: false,
        variations: [],
    }

    for (const group of groups) {
        const result = await generateVariations(productId, group)

        total.created += result.created
        total.skipped += result.skipped
        total.removed_default = total.removed_default || result.removed_default
        total.variations.push(...result.variations)
    }

    return total
}

export async function getConversionSuggestions(
    productId: number,
): Promise<ConversionSuggestion[]> {
    const response = await api.get<ConversionSuggestion[]>(
        `/products/${productId}/variations/conversion`,
    )

    return response.data
}

export interface ConversionItem {
    variation_id: number
    option_ids: number[]
}

export async function convertVariations(
    productId: number,
    items: ConversionItem[],
): Promise<ConversionResult> {
    const response = await api.post<ConversionResult>(
        `/products/${productId}/variations/convert`,
        { items },
    )

    return response.data
}
