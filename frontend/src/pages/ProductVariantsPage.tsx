import { useEffect, useState, type FormEvent } from "react"
import { Link, useLocation, useNavigate, useParams } from "react-router-dom"

import { getProducts } from "../api/products"
import { deleteVariation, updateVariation } from "../api/variations"
import { getVariationTypes } from "../api/variationTypes"

import { BulkStockModal } from "../components/BulkStockModal"
import { ConfirmDialog } from "../components/ConfirmDialog"
import { Icon } from "../components/Icon"
import { Modal } from "../components/Modal"
import { Notice } from "../components/Notice"
import { OptionDot } from "../components/OptionDot"
import { ProductLotsModal } from "../components/ProductLotsModal"
import { VariantEntryModal } from "../components/VariantEntryModal"
import { VariantMatrix } from "../components/VariantMatrix"
import { VariationGeneratorModal } from "../components/VariationGeneratorModal"

import { useNotice } from "../hooks/useNotice"

import type { Product, Variation, VariationType } from "../types"

import { barcodeErrorMessage, ignoreEnter } from "../utils/barcode"
import { formatCurrency } from "../utils/format"
import {
    DEFAULT_VARIATION_NAME,
    groupByFirstType,
    hasNoVariations,
    isColorType,
    isLegacy,
    isTyped,
    optionsLabel,
    totalStock,
    typesInUse,
    variationMatches,
} from "../utils/variations"

// ---- the barcode of one variation ----
function BarcodeModal({
    variation,
    onClose,
    onSaved,
}: {
    variation: Variation
    onClose: () => void
    onSaved: (message: string) => Promise<void>
}) {
    const [value, setValue] = useState(variation.barcode ?? "")
    const [error, setError] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)

    async function handleSubmit(event: FormEvent) {
        event.preventDefault()
        setError(null)
        setSaving(true)

        try {
            await updateVariation(variation.id, {
                name: variation.name,
                barcode: value.trim() || null,
            })
            await onSaved(`Código de barras de "${variation.name}" atualizado.`)
        } catch (e) {
            setSaving(false)
            setError(barcodeErrorMessage(e) ?? "Não foi possível salvar o código de barras.")
        }
    }

    return (
        <Modal open title="Código de barras" onClose={onClose} widthClass="max-w-md">
            <form onSubmit={handleSubmit} className="space-y-4">
                <p className="text-sm text-slate-600">{variation.name}</p>
                <input
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    onKeyDown={ignoreEnter}
                    maxLength={50}
                    autoFocus
                    placeholder="Bipe ou digite o código (vazio apaga)"
                    aria-label="Código de barras"
                    className="ui-input w-full"
                />
                {error && (
                    <p role="alert" className="text-sm text-red-600">
                        {error}
                    </p>
                )}
                <div className="flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="btn btn-ghost">
                        Cancelar
                    </button>
                    <button type="submit" disabled={saving} className="btn btn-primary">
                        Salvar
                    </button>
                </div>
            </form>
        </Modal>
    )
}

export function ProductVariantsPage() {
    const { productId } = useParams()
    const id = Number(productId)
    const location = useLocation()
    const navigate = useNavigate()

    const [product, setProduct] = useState<Product | null>(null)
    const [types, setTypes] = useState<VariationType[]>([])
    const [loaded, setLoaded] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const [search, setSearch] = useState("")
    const [filterOptionId, setFilterOptionId] = useState<number | null>(null)
    const [onlyEmpty, setOnlyEmpty] = useState(false)
    // null = the screen decides (grid on a computer, list on a phone)
    const [view, setView] = useState<"list" | "grid" | null>(null)
    const [open, setOpen] = useState<Record<number, boolean>>({})
    const [menuId, setMenuId] = useState<number | null>(null)

    const [entryVariation, setEntryVariation] = useState<Variation | null>(null)
    const [barcodeVariation, setBarcodeVariation] = useState<Variation | null>(null)
    const [variationToRemove, setVariationToRemove] = useState<Variation | null>(null)
    const [showGenerator, setShowGenerator] = useState(false)
    const [showLots, setShowLots] = useState(false)
    const [showBulk, setShowBulk] = useState(false)

    const { notice, showNotice } = useNotice()

    const [isDesktop] = useState(() => window.matchMedia("(min-width: 1280px)").matches)

    async function loadData() {
        try {
            const [products, typeList] = await Promise.all([getProducts(), getVariationTypes()])

            setProduct(products.find((item) => item.id === id) ?? null)
            setTypes(typeList)
            setError(null)
        } catch {
            setError("Não foi possível carregar as variantes.")
        } finally {
            setLoaded(true)
        }
    }

    useEffect(() => {
        loadData()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id])

    // the conversion screen sends a message along when it comes back here
    useEffect(() => {
        const message = (location.state as { notice?: string } | null)?.notice

        if (message) showNotice(message)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // right after a product is registered with its variations, the stock entry opens by itself
    useEffect(() => {
        if (!loaded || !product) return

        if ((location.state as { openBulk?: boolean } | null)?.openBulk) {
            setShowBulk(true)
            navigate(location.pathname, { replace: true, state: null })
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [loaded, product])

    // a click anywhere else closes the "..." menu of a row
    useEffect(() => {
        if (menuId === null) return

        function handleClick(event: MouseEvent) {
            if (!(event.target as HTMLElement).closest("[data-variant-menu]")) setMenuId(null)
        }

        document.addEventListener("mousedown", handleClick)
        return () => document.removeEventListener("mousedown", handleClick)
    }, [menuId])

    async function handleChanged(message: string) {
        setEntryVariation(null)
        setBarcodeVariation(null)
        setShowGenerator(false)
        setShowBulk(false)
        await loadData()
        showNotice(message)
    }

    async function handleRemove() {
        if (!variationToRemove) return

        const label = variationToRemove.name
        setError(null)

        try {
            await deleteVariation(variationToRemove.id)
            await loadData()
            showNotice(`Variante "${label}" removida.`)
        } catch {
            setError(
                `Não foi possível remover "${label}". Ela precisa estar sem estoque e sem histórico de movimentações.`,
            )
        } finally {
            setVariationToRemove(null)
        }
    }

    if (!loaded) {
        return <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-slate-500">Carregando…</div>
    }

    if (!product) {
        return (
            <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
                <p className="empty-state">
                    {error ?? "Produto não encontrado."}{" "}
                    <Link to="/products" className="font-medium text-brand-700">
                        Voltar aos produtos
                    </Link>
                </p>
            </div>
        )
    }

    const variations = product.variations
    const typed = variations.filter(isTyped)
    // everything that is not made of options: the default one and the old, hand-typed ones
    const untyped = variations.filter((variation) => !isTyped(variation))
    const convertible = variations.filter(isLegacy)
    const usedTypes = typesInUse(typed, types)
    const canGrid = usedTypes.length === 2
    const effectiveView = canGrid ? (view ?? (isDesktop ? "grid" : "list")) : "list"

    const searching = search.trim() !== "" || filterOptionId !== null || onlyEmpty
    const passes = (variation: Variation) =>
        variationMatches(variation, search) &&
        (filterOptionId === null ||
            variation.options.some((option) => option.id === filterOptionId)) &&
        (!onlyEmpty || variation.stock_quantity === 0)

    const visibleTyped = typed.filter(passes)
    const visibleUntyped = untyped
        .filter(passes)
        // the empty default one only gets in the way once there are real variations
        .filter(
            (variation) =>
                typed.length === 0 ||
                variation.name !== DEFAULT_VARIATION_NAME ||
                variation.stock_quantity > 0,
        )
    const groups = groupByFirstType(visibleTyped, types)

    const empty = hasNoVariations(product)
    const nothingFound = !empty && visibleTyped.length === 0 && visibleUntyped.length === 0

    function labelOf(variation: Variation): string {
        return isTyped(variation) ? optionsLabel(variation) : variation.name
    }

    function renderRow(variation: Variation) {
        const typedRow = isTyped(variation)
        // the dot of the color, when one of the types is "Cor"
        const colorOption = variation.options.find((option) => isColorType(option.type_name))

        return (
            <li
                key={variation.id}
                className="relative flex min-h-14 items-center gap-2.5 border-t border-slate-100 px-3 py-2 first:border-t-0"
            >
                {colorOption && (
                    <OptionDot typeName={colorOption.type_name} optionName={colorOption.name} />
                )}

                <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium break-words text-slate-900">
                        {labelOf(variation)}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        {variation.barcode ? (
                            <span className="font-mono">Código {variation.barcode}</span>
                        ) : (
                            "Sem código de barras"
                        )}
                        {!typedRow && variation.name !== DEFAULT_VARIATION_NAME && (
                            <span className="badge bg-slate-100 text-slate-600">
                                Variação antiga
                            </span>
                        )}
                    </p>
                </div>

                {variation.stock_quantity > 0 ? (
                    <span className="text-sm font-semibold text-slate-900 tabular-nums">
                        {variation.stock_quantity}
                    </span>
                ) : (
                    <span className="badge bg-red-100 text-red-700">0</span>
                )}

                <button
                    type="button"
                    onClick={() => setEntryVariation(variation)}
                    aria-label={`Lançar entrada em ${labelOf(variation)}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 hover:bg-brand-100"
                >
                    <Icon name="plus" className="h-5 w-5" />
                </button>

                <div data-variant-menu className="relative">
                    <button
                        type="button"
                        onClick={() => setMenuId(menuId === variation.id ? null : variation.id)}
                        aria-label={`Mais ações de ${labelOf(variation)}`}
                        aria-expanded={menuId === variation.id}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                    >
                        <Icon name="dots" className="h-5 w-5" />
                    </button>

                    {menuId === variation.id && (
                        <div className="absolute top-full right-0 z-20 mt-1 grid w-56 rounded-xl border border-slate-200 bg-surface p-1.5 shadow-lg">
                            <button
                                type="button"
                                onClick={() => {
                                    setMenuId(null)
                                    setBarcodeVariation(variation)
                                }}
                                className="min-h-11 rounded-lg px-3 text-left text-sm hover:bg-slate-100"
                            >
                                {variation.barcode ? "Editar código de barras" : "Adicionar código de barras"}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setMenuId(null)
                                    setEntryVariation(variation)
                                }}
                                className="min-h-11 rounded-lg px-3 text-left text-sm hover:bg-slate-100"
                            >
                                Lançar entrada
                            </button>
                            {variations.length > 1 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMenuId(null)
                                        setVariationToRemove(variation)
                                    }}
                                    className="min-h-11 rounded-lg px-3 text-left text-sm text-red-600 hover:bg-red-50"
                                >
                                    Remover variante
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </li>
        )
    }

    const filterOptions = usedTypes.flatMap((type) => type.options)

    // what can receive stock: the real variations (the empty default one only gets in the way)
    const bulkVariations = variations.filter(
        (variation) =>
            isTyped(variation) ||
            typed.length === 0 ||
            variation.name !== DEFAULT_VARIATION_NAME ||
            variation.stock_quantity > 0,
    )

    return (
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
            <Link
                to="/products"
                className="mb-3 inline-flex min-h-9 items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"
            >
                <Icon name="chevron" className="h-4 w-4 rotate-90" />
                Produtos
            </Link>

            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="page-title">{product.name}</h1>
                    <p className="text-sm text-slate-500">
                        {empty ? "Sem variações" : `${variations.length} ${variations.length === 1 ? "variante" : "variantes"}`}{" "}
                        · {totalStock(variations)} unidades · {formatCurrency(product.price)}
                    </p>
                </div>

                <div className="flex flex-wrap gap-2">
                    {variations.length > 1 && (
                        <button onClick={() => setShowBulk(true)} className="btn btn-primary">
                            Lançar estoque
                        </button>
                    )}
                    <button onClick={() => setShowLots(true)} className="btn btn-secondary">
                        Lotes
                    </button>
                    <button
                        onClick={() => setShowGenerator(true)}
                        className={`btn ${typed.length > 0 ? "btn-secondary" : "btn-primary"}`}
                    >
                        <Icon name="plus" className="h-4 w-4" />
                        {typed.length > 0 ? "Tipo ou opção" : "Adicionar variações"}
                    </button>
                </div>
            </div>

            {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

            {convertible.length > 0 && (
                <div className="mb-4 flex gap-3 rounded-xl border border-brand-100 bg-brand-50 p-4 text-sm text-slate-800">
                    <Icon name="layers" className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                    <div>
                        <p>
                            <strong>
                                {convertible.length === 1
                                    ? "Uma variação foi criada"
                                    : `${convertible.length} variações foram criadas`}{" "}
                                antes dos tipos.
                            </strong>{" "}
                            Converta para filtrar por tamanho e cor e usar a grade. Estoque e códigos
                            são mantidos.
                        </p>
                        {types.length > 0 ? (
                            <Link
                                to={`/products/${product.id}/convert`}
                                className="btn btn-secondary mt-3"
                            >
                                Converter para tipos
                            </Link>
                        ) : (
                            <p className="mt-2">
                                Primeiro crie os tipos (Tamanho, Cor...) em{" "}
                                <Link to="/variation-types" className="font-medium text-brand-700">
                                    Tipos de variação
                                </Link>
                                .
                            </p>
                        )}
                    </div>
                </div>
            )}

            {empty ? (
                <div className="empty-state flex flex-col items-center gap-3">
                    <Icon name="layers" className="h-8 w-8 text-slate-400" />
                    <p className="font-medium text-slate-700">
                        Este produto ainda não tem variações
                    </p>
                    <p className="max-w-md">
                        Use variações quando o mesmo produto tem tamanhos, cores ou sabores
                        diferentes. O estoque fica separado por combinação.
                    </p>
                    <button onClick={() => setShowGenerator(true)} className="btn btn-primary">
                        <Icon name="plus" className="h-4 w-4" />
                        Adicionar variações
                    </button>
                </div>
            ) : (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="relative min-w-52 flex-1">
                            <Icon
                                name="search"
                                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                            />
                            <input
                                type="search"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Buscar: G, Preta, G preta…"
                                aria-label="Buscar variante"
                                className="ui-input w-full pl-9"
                            />
                        </div>

                        {canGrid && (
                            <div
                                role="group"
                                aria-label="Modo de exibição"
                                className="inline-flex rounded-xl bg-slate-100 p-1"
                            >
                                {(["list", "grid"] as const).map((mode) => (
                                    <button
                                        key={mode}
                                        type="button"
                                        aria-pressed={effectiveView === mode}
                                        onClick={() => setView(mode)}
                                        className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm transition ${
                                            effectiveView === mode
                                                ? "bg-surface font-semibold text-slate-900 shadow-xs"
                                                : "font-medium text-slate-600"
                                        }`}
                                    >
                                        <Icon
                                            name={mode === "list" ? "list" : "grid"}
                                            className="h-4 w-4"
                                        />
                                        {mode === "list" ? "Lista" : "Grade"}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="scroll-fade-x -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
                        <button
                            type="button"
                            aria-pressed={filterOptionId === null && !onlyEmpty}
                            onClick={() => {
                                setFilterOptionId(null)
                                setOnlyEmpty(false)
                            }}
                            className={`shrink-0 ${chip(filterOptionId === null && !onlyEmpty)}`}
                        >
                            Todas
                        </button>
                        {filterOptions.map((option) => (
                            <button
                                key={option.id}
                                type="button"
                                aria-pressed={filterOptionId === option.id}
                                onClick={() => {
                                    setFilterOptionId(filterOptionId === option.id ? null : option.id)
                                    setOnlyEmpty(false)
                                }}
                                className={`shrink-0 ${chip(filterOptionId === option.id)}`}
                            >
                                <OptionDot typeName={option.type_name} optionName={option.name} />
                                {option.name}
                            </button>
                        ))}
                        <button
                            type="button"
                            aria-pressed={onlyEmpty}
                            onClick={() => {
                                setOnlyEmpty(!onlyEmpty)
                                setFilterOptionId(null)
                            }}
                            className={`shrink-0 ${chip(onlyEmpty)}`}
                        >
                            Sem estoque
                        </button>
                    </div>

                    {nothingFound ? (
                        <div className="empty-state flex flex-col items-center gap-3">
                            <Icon name="search" className="h-7 w-7 text-slate-400" />
                            <p className="font-medium text-slate-700">
                                Nenhuma variante encontrada
                            </p>
                            <button
                                onClick={() => {
                                    setSearch("")
                                    setFilterOptionId(null)
                                    setOnlyEmpty(false)
                                }}
                                className="btn btn-secondary"
                            >
                                Limpar busca
                            </button>
                        </div>
                    ) : (
                        <>
                            {effectiveView === "grid" && canGrid ? (
                                <VariantMatrix
                                    all={typed}
                                    visible={visibleTyped}
                                    rowType={usedTypes[0]}
                                    columnType={usedTypes[1]}
                                    onEntry={setEntryVariation}
                                />
                            ) : usedTypes.length === 1 ? (
                                // one type only: groups of one variant each would just repeat the list
                                visibleTyped.length > 0 && (
                                    <section className="overflow-hidden rounded-xl border border-slate-200 bg-surface">
                                        <ul>{visibleTyped.map(renderRow)}</ul>
                                    </section>
                                )
                            ) : (
                                groups.map((group, index) => {
                                    const expanded = searching || (open[group.option.id] ?? index === 0)

                                    return (
                                        <section
                                            key={group.option.id}
                                            className="overflow-hidden rounded-xl border border-slate-200 bg-surface"
                                        >
                                            <button
                                                type="button"
                                                aria-expanded={expanded}
                                                onClick={() =>
                                                    setOpen((current) => ({
                                                        ...current,
                                                        [group.option.id]: !expanded,
                                                    }))
                                                }
                                                className="flex min-h-14 w-full items-center gap-3 px-3.5 text-left"
                                            >
                                                <span className="text-base font-semibold text-slate-900">
                                                    {group.option.type_name} {group.option.name}
                                                </span>
                                                <span className="flex-1 text-sm text-slate-500">
                                                    {group.variations.length}{" "}
                                                    {group.variations.length === 1 ? "variante" : "variantes"}
                                                </span>
                                                <span className="text-sm font-semibold tabular-nums">
                                                    {totalStock(group.variations)} un
                                                </span>
                                                <Icon
                                                    name="chevron"
                                                    className={`h-4 w-4 text-slate-400 transition ${expanded ? "rotate-180" : ""}`}
                                                />
                                            </button>
                                            {expanded && (
                                                <ul className="border-t border-slate-100">
                                                    {group.variations.map(renderRow)}
                                                </ul>
                                            )}
                                        </section>
                                    )
                                })
                            )}

                            {visibleUntyped.length > 0 && (
                                <section className="overflow-hidden rounded-xl border border-slate-200 bg-surface">
                                    {typed.length > 0 && (
                                        <h2 className="border-b border-slate-100 px-3.5 py-3 text-sm font-semibold text-slate-700">
                                            Sem tipo
                                        </h2>
                                    )}
                                    <ul>{visibleUntyped.map(renderRow)}</ul>
                                </section>
                            )}
                        </>
                    )}
                </div>
            )}

            {entryVariation && (
                <VariantEntryModal
                    product={product}
                    variation={entryVariation}
                    onClose={() => setEntryVariation(null)}
                    onDone={handleChanged}
                />
            )}

            {barcodeVariation && (
                <BarcodeModal
                    variation={barcodeVariation}
                    onClose={() => setBarcodeVariation(null)}
                    onSaved={handleChanged}
                />
            )}

            {showGenerator && (
                <VariationGeneratorModal
                    product={product}
                    types={types}
                    onClose={() => setShowGenerator(false)}
                    onTypesChanged={async () => setTypes(await getVariationTypes())}
                    onDone={handleChanged}
                />
            )}

            {showBulk && (
                <BulkStockModal
                    product={product}
                    types={types}
                    variations={bulkVariations}
                    gridTypes={canGrid ? [usedTypes[0], usedTypes[1]] : null}
                    onClose={() => setShowBulk(false)}
                    onRefresh={loadData}
                    onDone={handleChanged}
                />
            )}

            {showLots && (
                <ProductLotsModal
                    product={product}
                    onClose={() => setShowLots(false)}
                    onChanged={async (message) => {
                        await loadData()
                        showNotice(message)
                    }}
                />
            )}

            <ConfirmDialog
                open={variationToRemove !== null}
                title="Remover variante"
                message={`Remover a variante "${variationToRemove ? labelOf(variationToRemove) : ""}"? Só é possível se ela estiver sem estoque e sem histórico de movimentações.`}
                confirmLabel="Remover"
                onConfirm={handleRemove}
                onCancel={() => setVariationToRemove(null)}
            />

            <Notice message={notice} />
        </div>
    )
}

const chip = (on: boolean) =>
    `inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm whitespace-nowrap transition ${
        on
            ? "border-brand-700 bg-brand-700 font-semibold text-white"
            : "border-slate-300 bg-surface font-medium text-slate-700 hover:border-slate-400"
    }`
