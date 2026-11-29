import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"

import { convertVariations, getConversionSuggestions } from "../api/variations"
import { getProducts } from "../api/products"
import { getVariationTypes } from "../api/variationTypes"

import { Icon } from "../components/Icon"

import type { ConversionSuggestion, Product, VariationType } from "../types"

import { variationErrorMessage } from "../utils/variationErrors"

interface Row {
    variationId: number
    name: string
    matched: boolean
    // type id -> the option chosen for it ("" = none yet)
    choice: Record<number, string>
}

export function ConvertVariationsPage() {
    const { productId } = useParams()
    const id = Number(productId)
    const navigate = useNavigate()

    const [product, setProduct] = useState<Product | null>(null)
    const [types, setTypes] = useState<VariationType[]>([])
    const [rows, setRows] = useState<Row[]>([])
    // the types shown as one drop-down each, in every row
    const [shownTypeIds, setShownTypeIds] = useState<number[]>([])
    const [loaded, setLoaded] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        async function load() {
            try {
                const [products, typeList, suggestions] = await Promise.all([
                    getProducts(),
                    getVariationTypes(),
                    getConversionSuggestions(id),
                ])

                setProduct(products.find((item) => item.id === id) ?? null)
                setTypes(typeList)
                setRows(buildRows(suggestions, typeList))
                setShownTypeIds(pickShownTypes(suggestions, typeList))
            } catch {
                setError("Não foi possível carregar as sugestões de conversão.")
            } finally {
                setLoaded(true)
            }
        }

        load()
    }, [id])

    function typeOfOption(optionId: number, typeList: VariationType[]): number | null {
        return typeList.find((type) => type.options.some((option) => option.id === optionId))?.id ?? null
    }

    function buildRows(suggestions: ConversionSuggestion[], typeList: VariationType[]): Row[] {
        return suggestions.map((suggestion) => {
            const choice: Record<number, string> = {}

            for (const optionId of suggestion.option_ids) {
                const typeId = typeOfOption(optionId, typeList)

                if (typeId !== null) choice[typeId] = String(optionId)
            }

            return {
                variationId: suggestion.variation_id,
                name: suggestion.name,
                matched: suggestion.matched,
                choice,
            }
        })
    }

    // the types the system recognized somewhere; when it recognized nothing, the first two
    function pickShownTypes(suggestions: ConversionSuggestion[], typeList: VariationType[]): number[] {
        const found = new Set<number>()

        for (const suggestion of suggestions) {
            for (const optionId of suggestion.option_ids) {
                const typeId = typeOfOption(optionId, typeList)

                if (typeId !== null) found.add(typeId)
            }
        }

        const ids = found.size > 0 ? [...found] : typeList.slice(0, 2).map((type) => type.id)

        return ids.sort((a, b) => a - b)
    }

    function setChoice(variationId: number, typeId: number, value: string) {
        setRows((current) =>
            current.map((row) =>
                row.variationId === variationId
                    ? { ...row, choice: { ...row.choice, [typeId]: value } }
                    : row,
            ),
        )
    }

    const shownTypes = shownTypeIds
        .map((typeId) => types.find((type) => type.id === typeId))
        .filter((type): type is VariationType => type !== undefined)

    const isComplete = (row: Row) =>
        shownTypes.length > 0 && shownTypes.every((type) => row.choice[type.id])

    const combinationOf = (row: Row) =>
        shownTypes
            .map((type) => Number(row.choice[type.id]))
            .sort((a, b) => a - b)
            .join("|")

    // two lines that end up as the same combination (G Preta / Preta G) cannot both be converted,
    // and neither can one that repeats a variation the product already has made of options
    const takenBy = new Map<string, string>()

    for (const variation of product?.variations ?? []) {
        if (variation.options.length > 0) {
            takenBy.set(
                variation.options
                    .map((option) => option.id)
                    .sort((a, b) => a - b)
                    .join("|"),
                variation.name,
            )
        }
    }

    // row -> the name it repeats (the first line wins)
    const repeats = new Map<number, string>()

    for (const row of rows) {
        if (!isComplete(row)) continue

        const key = combinationOf(row)
        const owner = takenBy.get(key)

        if (owner !== undefined) {
            repeats.set(row.variationId, owner)
        } else {
            takenBy.set(key, row.name)
        }
    }

    const isReady = (row: Row) => isComplete(row) && !repeats.has(row.variationId)
    const ready = rows.filter(isReady)
    const pending = rows.length - ready.length

    // what the variation will be called: "G / Preta"
    function futureName(row: Row): string {
        return shownTypes
            .map((type) => type.options.find((option) => String(option.id) === row.choice[type.id])?.name)
            .filter(Boolean)
            .join(" / ")
    }

    async function handleApply() {
        setError(null)
        setSaving(true)

        try {
            const result = await convertVariations(
                id,
                ready.map((row) => ({
                    variation_id: row.variationId,
                    option_ids: shownTypes.map((type) => Number(row.choice[type.id])),
                })),
            )

            navigate(`/products/${id}/variants`, {
                state: {
                    notice: `${result.converted} ${result.converted === 1 ? "variação convertida" : "variações convertidas"}.`,
                },
            })
        } catch (e) {
            setSaving(false)
            setError(variationErrorMessage(e, "Não foi possível converter as variações."))
        }
    }

    if (!loaded) {
        return <div className="mx-auto max-w-4xl px-4 py-6 text-sm text-slate-500">Carregando…</div>
    }

    return (
        <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-8">
            <Link
                to={`/products/${id}/variants`}
                className="mb-3 inline-flex min-h-9 items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"
            >
                <Icon name="chevron" className="h-4 w-4 rotate-90" />
                Variantes
            </Link>

            <div className="mb-5">
                <h1 className="page-title">Converter variações antigas</h1>
                <p className="text-sm text-slate-500">
                    {product?.name ?? "Produto"} · confira a sugestão de cada linha antes de aplicar.
                </p>
            </div>

            {error && rows.length === 0 && (
                <p role="alert" className="mb-4 text-sm text-red-600">
                    {error}
                </p>
            )}

            {types.length === 0 ? (
                <p className="empty-state">
                    Para converter, crie primeiro os tipos (Tamanho, Cor...) em{" "}
                    <Link to="/variation-types" className="font-medium text-brand-700">
                        Tipos de variação
                    </Link>
                    .
                </p>
            ) : rows.length === 0 ? (
                <p className="empty-state">
                    Este produto não tem variações antigas para converter.{" "}
                    <Link to={`/products/${id}/variants`} className="font-medium text-brand-700">
                        Voltar às variantes
                    </Link>
                </p>
            ) : (
                <div className="space-y-4">
                    <p className="flex gap-2.5 rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm text-slate-800">
                        <Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                        <span>
                            Entendemos <strong>{ready.length} de {rows.length}</strong>.{" "}
                            {pending > 0
                                ? `Corrija as linhas em amarelo ou deixe como variação antiga.`
                                : "Tudo pronto."}{" "}
                            Estoque, lotes e códigos são mantidos. Nada muda até você aplicar.
                        </span>
                    </p>

                    <ul className="space-y-2">
                        {rows.map((row) => {
                            const rowReady = isReady(row)

                            return (
                                <li
                                    key={row.variationId}
                                    className={`grid gap-3 rounded-xl border p-3 md:grid-cols-[minmax(0,1.1fr)_repeat(var(--cols),minmax(0,1fr))_auto] md:items-center ${
                                        rowReady
                                            ? "border-slate-200 bg-surface"
                                            : "border-amber-300 bg-amber-50"
                                    }`}
                                    style={{ "--cols": shownTypes.length } as React.CSSProperties}
                                >
                                    <div className="min-w-0">
                                        <p className="truncate font-semibold text-slate-900">
                                            {row.name}
                                        </p>
                                        <p className="text-xs text-slate-500">
                                            {rowReady
                                                ? `Vai virar: ${futureName(row)}`
                                                : repeats.has(row.variationId)
                                                  ? `Igual a "${repeats.get(row.variationId)}": deixe como variação antiga ou escolha outra combinação`
                                                  : Object.keys(row.choice).length === 0
                                                    ? "Não entendemos este nome"
                                                    : "Entendemos só uma parte: complete"}
                                        </p>
                                    </div>

                                    {shownTypes.map((type) => (
                                        <select
                                            key={type.id}
                                            value={row.choice[type.id] ?? ""}
                                            onChange={(event) =>
                                                setChoice(row.variationId, type.id, event.target.value)
                                            }
                                            aria-label={`${type.name} de ${row.name}`}
                                            className="ui-input w-full"
                                        >
                                            <option value="">{type.name}: escolha</option>
                                            {type.options.map((option) => (
                                                <option key={option.id} value={option.id}>
                                                    {type.name}: {option.name}
                                                </option>
                                            ))}
                                        </select>
                                    ))}

                                    <span
                                        className={`badge justify-self-start ${
                                            rowReady
                                                ? "bg-green-100 text-green-800"
                                                : "bg-amber-100 text-amber-900"
                                        }`}
                                    >
                                        {rowReady
                                            ? "Pronta"
                                            : repeats.has(row.variationId)
                                              ? "Repetida"
                                              : "Revisar"}
                                    </span>
                                </li>
                            )
                        })}
                    </ul>

                    {error && (
                        <p role="alert" className="text-sm text-red-600">
                            {error}
                        </p>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4">
                        {pending > 0 && (
                            <span className="mr-auto text-sm text-slate-500">
                                {pending} {pending === 1 ? "ficará" : "ficarão"} como variação antiga
                            </span>
                        )}
                        <Link to={`/products/${id}/variants`} className="btn btn-ghost">
                            Cancelar
                        </Link>
                        <button
                            onClick={handleApply}
                            disabled={ready.length === 0 || saving}
                            className="btn btn-primary"
                        >
                            Aplicar {ready.length} {ready.length === 1 ? "conversão" : "conversões"}
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}
