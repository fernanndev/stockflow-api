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
