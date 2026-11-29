import { useEffect, useState } from "react"

import { getVariationTypes } from "../api/variationTypes"

import { Icon } from "../components/Icon"
import { Notice } from "../components/Notice"
import { OptionDot } from "../components/OptionDot"
import { VariationTypeModal } from "../components/VariationTypeModal"

import { useNotice } from "../hooks/useNotice"

import type { VariationType } from "../types"

const PREVIEW_OPTIONS = 6

export function VariationTypesPage() {
    const [types, setTypes] = useState<VariationType[]>([])
    const [loaded, setLoaded] = useState(false)
    const [error, setError] = useState<string | null>(null)
    // an id = editing that type, "new" = creating one
    const [editing, setEditing] = useState<number | "new" | null>(null)
    const { notice, showNotice } = useNotice()

    async function loadTypes() {
        try {
            setTypes(await getVariationTypes())
            setError(null)
        } catch {
            setError("Não foi possível carregar os tipos de variação.")
        } finally {
            setLoaded(true)
        }
    }

    useEffect(() => {
        loadTypes()
    }, [])

    async function handleChanged(message?: string) {
        await loadTypes()

        if (message) showNotice(message)
    }

    const editingType =
        typeof editing === "number" ? (types.find((type) => type.id === editing) ?? null) : null

    return (
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="page-title">Tipos de variação</h1>
                    <p className="text-sm text-slate-500">
                        Tamanho, cor, sabor... Servem para todos os produtos da loja.
                    </p>
                </div>
                <button onClick={() => setEditing("new")} className="btn btn-primary">
                    + Novo tipo
                </button>
            </div>

            {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

            {loaded && types.length === 0 && !error ? (
                <div className="empty-state flex flex-col items-center gap-3">
                    <Icon name="layers" className="h-8 w-8 text-slate-400" />
                    <p className="font-medium text-slate-700">Nenhum tipo criado ainda</p>
                    <p className="max-w-md">
                        Crie tipos como Tamanho e Cor uma vez só. Depois, cada produto escolhe quais
                        usar e o sistema cria todas as combinações de uma vez.
                    </p>
                    <button onClick={() => setEditing("new")} className="btn btn-primary">
                        + Criar o primeiro tipo
                    </button>
                </div>
            ) : (
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {types.map((type) => (
                        <li key={type.id}>
                            <button
                                type="button"
                                onClick={() => setEditing(type.id)}
                                className="card flex h-full w-full flex-col gap-3 p-4 text-left transition hover:border-brand-600 hover:shadow-sm"
                            >
                                <span className="flex items-center justify-between gap-2">
                                    <span className="text-base font-semibold text-slate-900">
                                        {type.name}
                                    </span>
                                    <Icon name="chevron" className="h-4 w-4 -rotate-90 text-slate-400" />
                                </span>

                                <span className="flex flex-wrap gap-1.5">
                                    {type.options.slice(0, PREVIEW_OPTIONS).map((option) => (
                                        <span
                                            key={option.id}
                                            className="inline-flex min-h-7 items-center gap-1.5 rounded-full border border-slate-200 px-2.5 text-sm text-slate-700"
                                        >
                                            <OptionDot
                                                typeName={type.name}
                                                optionName={option.name}
                                            />
                                            {option.name}
                                        </span>
                                    ))}
                                    {type.options.length > PREVIEW_OPTIONS && (
                                        <span className="self-center text-sm text-slate-500">
                                            +{type.options.length - PREVIEW_OPTIONS}
                                        </span>
                                    )}
                                    {type.options.length === 0 && (
                                        <span className="text-sm text-slate-400">Sem opções</span>
                                    )}
                                </span>

                                <span className="mt-auto text-sm text-slate-500">
                                    {type.options.length}{" "}
                                    {type.options.length === 1 ? "opção" : "opções"} ·{" "}
                                    {type.usage_count > 0
                                        ? `em ${type.usage_count} ${type.usage_count === 1 ? "variação" : "variações"}`
                                        : "sem uso"}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            {editing !== null && (editing === "new" || editingType) && (
                <VariationTypeModal
                    key={editing}
                    variationType={editing === "new" ? null : editingType}
                    onClose={() => setEditing(null)}
                    onChanged={handleChanged}
                />
            )}

            <Notice message={notice} />
        </div>
    )
}
