import { api } from "./client"
import type { VariationOption, VariationType } from "../types"

export async function getVariationTypes(): Promise<VariationType[]> {
    const response = await api.get<VariationType[]>("/variation-types/")
    return response.data
}

export async function createVariationType(
    name: string,
    options: string[] = [],
): Promise<VariationType> {
    const response = await api.post<VariationType>("/variation-types/", { name, options })
    return response.data
}

export async function updateVariationType(id: number, name: string): Promise<VariationType> {
    const response = await api.put<VariationType>(`/variation-types/${id}`, { name })
    return response.data
}

export async function deleteVariationType(id: number): Promise<void> {
    await api.delete(`/variation-types/${id}`)
}

export async function addVariationOption(typeId: number, name: string): Promise<VariationOption> {
    const response = await api.post<VariationOption>(`/variation-types/${typeId}/options`, {
        name,
    })
    return response.data
}

export async function renameVariationOption(id: number, name: string): Promise<VariationOption> {
    const response = await api.put<VariationOption>(`/variation-options/${id}`, { name })
    return response.data
}

export async function deleteVariationOption(id: number): Promise<void> {
    await api.delete(`/variation-options/${id}`)
}

export async function reorderVariationOptions(
    typeId: number,
    optionIds: number[],
): Promise<VariationType> {
    const response = await api.put<VariationType>(`/variation-types/${typeId}/options/order`, {
        option_ids: optionIds,
    })
    return response.data
}
