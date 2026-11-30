import { useEffect, useState, type KeyboardEvent } from "react"
import { Link, useSearchParams } from "react-router-dom"

import { getCategories } from "../api/categories"
import { deleteProduct, getProducts } from "../api/products"
import { getStockMovements } from "../api/stockMovements"

import { ConfirmDialog } from "../components/ConfirmDialog"
import { ExpirationBadge } from "../components/ExpirationBadge"
import { Modal } from "../components/Modal"
import { Notice } from "../components/Notice"
import { ProductFormModal } from "../components/ProductFormModal"
import { ProductLotsModal } from "../components/ProductLotsModal"
import { ProductSummaryModal } from "../components/ProductSummaryModal"
import { ProductThumb } from "../components/ProductThumb"
import { ProfitValue } from "../components/ProfitValue"
import { StalledBadge } from "../components/StalledBadge"
import { StockBadge } from "../components/StockBadge"

import { useNotice } from "../hooks/useNotice"

import type { Category, Product } from "../types"

import {
    daysSince,
    daysUntil,
    EXPIRING_SOON_DAYS,
    formatDate,
    formatDateTime,
    formatDaysAgo,
} from "../utils/date"
import { cardPriceOf } from "../utils/cardPrice"
import { formatCurrency, normalizeText } from "../utils/format"
import { getImageUrl } from "../utils/image" 
import { isStalled } from "../utils/products"
import { hasNoVariations } from "../utils/variations"

export function ProductsPage() {
    const [searchParams, setSearchParams] = useSearchParams()
    const categoryId = searchParams.get("category_id")
        ? Number(searchParams.get("category_id"))
        : null
    const productId = searchParams.get("product_id")
        ? Number(searchParams.get("product_id"))
        : null
    const status = searchParams.get("status")
    const search = searchParams.get("q") ?? ""
    const hasFilter =
        categoryId !== null || productId !== null || status !== null || search !== ""

    const [products, setProducts] = useState<Product[]>([])
    const [categories, setCategories] = useState<Category[]>([])
    const [error, setError] = useState<string | null>(null)
    const [showForm, setShowForm] = useState(false)
    const [editingProduct, setEditingProduct] = useState<Product | null>(null)
    const [productToDelete, setProductToDelete] = useState<Product | null>(null)
    const [movementCount, setMovementCount] = useState(0)
    const { notice, showNotice } = useNotice()
    const [previewProduct, setPreviewProduct] = useState<Product | null>(null)
    const [lotsProductId, setLotsProductId] = useState<number | null>(null)
    const lotsProduct = products.find((product) => product.id === lotsProductId) ?? null
    const [summaryProductId, setSummaryProductId] = useState<number | null> (null)
    const summaryProduct = products.find((product) => product.id === summaryProductId) ?? null
    const previewSrc = getImageUrl(previewProduct?.image_url ?? null)

    function setFilter(key: string, value: string) {
        const next = new URLSearchParams(searchParams)

        if (value) {
            next.set(key, value)
        } else {
            next.delete(key)
        }

        setSearchParams(next, { replace: true })
    }

    // a barcode reader types the code and presses Enter: open that product
    function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key !== "Enter") return

        event.preventDefault()

        const code = event.currentTarget.value.trim()

        if (!code) return

        const found = products.find((product) =>
            product.variations.some((variation) => variation.barcode === code),
        )

        if (found) {
            setSummaryProductId(found.id)
            setFilter("q", "")
        }
    }

    async function loadData() {
        try {
            const [productsData, categoriesData] = await Promise.all([
                getProducts(),
                getCategories(),
            ])
            setProducts(productsData)
            setCategories(categoriesData)
        } catch {
            setError("Não foi possível carregar os produtos.")
        }
    }

    useEffect(() => {
        loadData()
    }, [])

    const visibleProducts = products.filter((product) => {
        if (categoryId && product.category.id !== categoryId) return false
        if (productId && product.id !== productId) return false
        if (search) {
            const text = normalizeText(
                [
                    product.name,
                    product.description ?? "",
                    product.size ?? "",
                    ...product.variations.map((variation) => variation.barcode ?? ""),
                ].join(" "),
            )
            if (!text.includes(normalizeText(search))) return false
        }
        if (status === "low_stock" && product.stock_quantity > product.minimum_stock) {
            return false
        }
        if (
            status === "expiring" &&
            (!product.expiration_date || daysUntil(product.expiration_date) > EXPIRING_SOON_DAYS)
        ) {
            return false
        }
        const stalledMatch = status?.match(/^stalled_(\d+)$/)
        if (stalledMatch && !isStalled(product, Number(stalledMatch[1]))) return false
        return true
    })

    function openCreate() {
        setEditingProduct(null)
        setShowForm(true)
    }

    function openEdit(product: Product) {
        setEditingProduct(product)
        setShowForm(true)
    }

    async function handleSaved(message: string) {
        setShowForm(false)
        await loadData()
        showNotice(message)
    }

    async function handleLotsChanged(message: string) {
        await loadData()
        showNotice(message)
    }

    async function requestDelete(product: Product) {
        setError(null)

        try {
            const movements = await getStockMovements(product.id)
            setMovementCount(movements.length)
            setProductToDelete(product)
        } catch {
            setError("Não foi possível verificar o histórico do produto.")
        }
    }

    async function handleDelete() {
        if (!productToDelete) return
        const name = productToDelete.name
        setError(null)

        try {
            await deleteProduct(productToDelete.id)
            await loadData()
            showNotice(`Produto "${name}" excluído.`)
        } catch {
            setError("Não foi possível excluir o produto.")
        } finally {
            setProductToDelete(null)
        }
    }

    return (
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="page-title">
                        Produtos
                    </h1>
                    <p className="text-sm text-slate-500">
                        {visibleProducts.length}{" "}
                        {visibleProducts.length === 1 ? "produto" : "produtos"}
                    </p>
                </div>
                <button
                    onClick={openCreate}
                    className="btn btn-primary"
                >
                    + Novo produto
                </button>
            </div>

            <div className="mb-4 flex flex-wrap items-center gap-3">
                <input
                    type="search"
                    placeholder="Buscar por nome, descrição, tamanho ou código de barras"
                    value={search}
                    onChange={(e) => setFilter("q", e.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    className="ui-input w-full sm:max-w-sm"
                />
                <select
                    value={categoryId ?? ""}
                    onChange={(e) => setFilter("category_id", e.target.value)}
                    className="ui-input w-full sm:w-auto"
                >
                    <option value="">Todas as categorias</option>
                    {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                            {category.name}
                        </option>
                    ))}
                </select>
                <select
                    value={status ?? ""}
                    onChange={(e) => setFilter("status", e.target.value)}
                    className="ui-input w-full sm:w-auto"
                >
                    <option value="">Todas as situações</option>
                    <option value="low_stock">Estoque baixo</option>
                    <option value="expiring">Vencidos ou perto de vencer</option>
                    <option value="stalled_30">Parados há 30 dias ou mais</option>
                    <option value="stalled_60">Parados há 60 dias ou mais</option>
                    <option value="stalled_90">Parados há 90 dias ou mais</option>
                </select>
                {hasFilter && (
                    <button
                        onClick={() => setSearchParams({})}
                        className="text-sm font-medium text-brand-700 hover:underline"
                    >
                        Limpar filtros
                    </button>
                )}
            </div>

            {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

            {visibleProducts.length === 0 ? (
                <p className="empty-state">
                    Nenhum produto encontrado.
                </p>
            ) : (
                <>
                    <div className="card hidden overflow-x-auto xl:block">
                        <table className="w-full text-left text-sm">
                            <thead className="table-head">
                                <tr>
                                    <th className="px-3 py-3 font-medium">Produto</th>
                                    <th className="px-3 py-3 font-medium">Categoria</th>
                                    <th className="px-3 py-3 text-right font-medium">Preço</th>
                                    <th className="px-3 py-3 text-right font-medium">Lucro</th>
                                    <th className="px-3 py-3 text-right font-medium">Estoque</th>
                                    <th className="px-3 py-3 font-medium">Validade</th>
                                    <th className="px-3 py-3 font-medium">Cadastro</th>
                                    <th className="px-3 py-3 text-right font-medium">Ações</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {visibleProducts.map((product) => (
                                    <tr key={product.id} className="hover:bg-slate-50">
                                        <td className="px-3 py-3">
                                            <div className="flex items-center gap-3">
                                                <ProductThumb
                                                    product={product}
                                                    onClick={() => setPreviewProduct(product)}
                                                />
                                                <div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSummaryProductId(product.id)}
                                                        className="min-w-[9rem] text-left font-medium text-slate-900 hover:text-brand-700 hover:underline"
                                                    >
                                                        {product.name}
                                                    </button>
                                                    {product.size && (
                                                        <p className="text-xs text-slate-500">
                                                            {product.size}
                                                        </p>
                                                    )}
                                                    {!hasNoVariations(product) && (
                                                        <Link
                                                            to={`/products/${product.id}/variants`}
                                                            className="block text-xs font-medium text-brand-700 hover:underline"
                                                        >
                                                            {product.variations.length} variantes
                                                        </Link>
                                                    )}
                                                    {isStalled(product) && (
                                                        <p className="mt-0.5">
                                                            <StalledBadge product={product} />
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-3 py-3 text-slate-600">
                                            {product.category.name}
                                        </td>
                                        <td className="px-3 py-3 text-right text-slate-900">
                                            {formatCurrency(product.price)}
                                            <span className="block text-xs text-slate-500">
                                                cartão {formatCurrency(cardPriceOf(product))}
                                            </span>
                                        </td>
                                        <td className="px-3 py-3 text-right">
                                            <ProfitValue
                                                value={product.unit_profit}
                                                onMissingCost={() => openEdit(product)}
                                            />
                                        </td>
                                        <td className="px-3 py-3 text-right">
                                            <span className="whitespace-nowrap">
                                                <span className="font-medium text-slate-900">
                                                    {product.stock_quantity}
                                                </span>
                                                <span className="text-slate-500">
                                                    {" "}
                                                    / mín. {product.minimum_stock}
                                                </span>
                                            </span>
                                            <StockBadge
                                                quantity={product.stock_quantity}
                                                minimum={product.minimum_stock}
                                            />
                                        </td>
                                        <td className="px-3 py-3 text-slate-600">
                                            {product.expiration_date ? (
                                                <>
                                                    <span className="whitespace-nowrap">
                                                        {formatDate(product.expiration_date)}
                                                    </span>
                                                    <ExpirationBadge isoDate={product.expiration_date} />
                                                </>
                                            ) : (
                                                "—"
                                            )}
                                        </td>
                                        <td className="whitespace-nowrap px-3 py-3 text-slate-600">
                                            {formatDateTime(product.created_at)}
                                            <p className="text-xs text-slate-400">
                                                {formatDaysAgo(daysSince(product.created_at))}
                                            </p>
                                        </td>
                                        <td className="whitespace-nowrap px-3 py-3">
                                            <div className="flex justify-end gap-3 text-sm font-medium">
                                                <button
                                                    onClick={() => setLotsProductId(product.id)}
                                                    className="text-slate-600 hover:text-slate-900"
                                                >
                                                    Lotes
                                                </button>
                                                <button
                                                    onClick={() => openEdit(product)}
                                                    className="font-medium text-brand-700 hover:text-brand-800"
                                                >
                                                    Editar
                                                </button>
                                                <button
                                                    onClick={() => requestDelete(product)}
                                                    className="font-medium text-red-600 hover:text-red-800"
                                                >
                                                    Excluir
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 xl:hidden">
                        {visibleProducts.map((product) => (
                            <li
                                key={product.id}
                                className="card flex flex-col p-4"
                            >
                                <div className="flex items-start gap-3">
                                    <ProductThumb
                                        product={product}
                                        onClick={() => setPreviewProduct(product)}
                                    />
                                    <div className="min-w-0 flex-1">
                                        <button
                                            type="button"
                                            onClick={() => setSummaryProductId(product.id)}
                                            className="text-left font-medium text-slate-900 hover:text-brand-700 hover:underline"
                                        >
                                            {product.name}
                                        </button>
                                        <p className="text-sm text-slate-500">
                                            {product.category.name}
                                            {product.size ? ` · ${product.size}` : ""}
                                            {!hasNoVariations(product) && (
                                                <>
                                                    {" · "}
                                                    <Link
                                                        to={`/products/${product.id}/variants`}
                                                        className="font-medium text-brand-700 hover:underline"
                                                    >
                                                        {product.variations.length} variantes
                                                    </Link>
                                                </>
                                            )}
                                        </p>
                                        {isStalled(product) && (
                                            <p className="mt-1">
                                                <StalledBadge product={product} />
                                            </p>
                                        )}
                                    </div>
                                    <div className="text-right">
                                        <p className="whitespace-nowrap font-semibold tabular-nums text-slate-900">
                                            {formatCurrency(product.price)}
                                        </p>
                                        <p className="whitespace-nowrap text-xs tabular-nums text-slate-500">
                                            cartão {formatCurrency(cardPriceOf(product))}
                                        </p>
                                    </div>
                                </div>

                                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 border-t border-slate-100 pt-3 text-sm">
                                    <div>
                                        <dt className="text-xs font-medium text-slate-500">
                                            Estoque
                                        </dt>
                                        <dd className="mt-0.5 flex flex-wrap items-center gap-y-1 text-slate-900">
                                            <span className="font-semibold">{product.stock_quantity}</span>
                                            <span className="ml-1 text-slate-500">
                                                / mín. {product.minimum_stock}
                                            </span>
                                            <StockBadge
                                                quantity={product.stock_quantity}
                                                minimum={product.minimum_stock}
                                            />
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-xs font-medium text-slate-500">
                                            Lucro por unidade
                                        </dt>
                                        <dd className="mt-0.5 font-medium">
                                            <ProfitValue
                                                value={product.unit_profit}
                                                onMissingCost={() => openEdit(product)}
                                            />
                                        </dd>
                                    </div>
                                    <div className="col-span-2">
                                        <dt className="text-xs font-medium text-slate-500">
                                            Validade
                                        </dt>
                                        <dd className="mt-0.5 flex flex-wrap items-center gap-y-1 text-slate-900">
                                            {product.expiration_date ? (
                                                <>
                                                    {formatDate(product.expiration_date)}
                                                    <ExpirationBadge
                                                        isoDate={product.expiration_date}
                                                    />
                                                </>
                                            ) : (
                                                <span className="text-slate-500">Sem validade</span>
                                            )}
                                        </dd>
                                    </div>
                                    <div className="col-span-2">
                                        <dt className="text-xs font-medium text-slate-500">
                                            Cadastrado em
                                        </dt>
                                        <dd className="mt-0.5 text-slate-900">
                                            {formatDateTime(product.created_at)}
                                            <span className="text-slate-400">
                                                {" "}
                                                ({formatDaysAgo(daysSince(product.created_at))})
                                            </span>
                                        </dd>
                                    </div>
                                </dl>

                                <div className="mt-auto grid grid-cols-2 gap-2 pt-4 sm:grid-cols-4 md:grid-cols-2">
                                    <button
                                        onClick={() => setLotsProductId(product.id)}
                                        className="btn btn-secondary"
                                    >
                                        Lotes
                                    </button>
                                    <Link
                                        to={`/stock-movements?product_id=${product.id}`}
                                        className="btn btn-secondary"
                                    >
                                        Movimentar
                                    </Link>
                                    <button
                                        onClick={() => openEdit(product)}
                                        className="btn btn-secondary text-brand-700"
                                    >
                                        Editar
                                    </button>
                                    <button
                                        onClick={() => requestDelete(product)}
                                        className="btn btn-danger-outline"
                                    >
                                        Excluir
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </>
            )}

            <ProductFormModal
                open={showForm}
                product={editingProduct}
                categories={categories}
                defaultCategoryId={categoryId ?? 0}
                onClose={() => setShowForm(false)}
                onSaved={handleSaved}
            />

            <Modal
                open={previewProduct !== null && previewSrc !==null}
                title={previewProduct?.name ?? ""}
                onClose={() => setPreviewProduct(null)}
            >
                {previewSrc && (
                    <img
                        src={previewSrc}
                        alt={previewProduct?.name}
                        className="mx-auto max-h-[70vh] rounded-lg object-contain"
                    />
                )}
            </Modal>

            {summaryProduct && (
                <ProductSummaryModal 
                    product={summaryProduct}
                    onClose={() => setSummaryProductId(null)}
                    onOpenLots={() => {
                        setSummaryProductId(null)
                        setLotsProductId(summaryProduct.id)
                    }}
                    onEdit={() => {
                        setSummaryProductId(null)
                        openEdit(summaryProduct)
                    }}
                />
            )}

            {lotsProduct && (
                <ProductLotsModal
                    product={lotsProduct}
                    onClose={() => setLotsProductId(null)}
                    onChanged={handleLotsChanged}
                />
            )}

            <ConfirmDialog
                open={productToDelete !== null}
                title={movementCount > 0 ? "Excluir produto e histórico" : "Excluir produto"}
                message={
                    movementCount === 0
                        ? `"${productToDelete?.name}" não tem movimentações de estoque. Deseja excluí-lo mesmo assim?`
                        : `"${productToDelete?.name}" tem ${movementCount} ${
                              movementCount === 1
                                  ? "movimentação registrada"
                                  : "movimentações registradas"
                          }. Ao excluir o produto, todo esse histórico também será apagado e não poderá ser recuperado. Deseja continuar?`
                }
                confirmLabel={movementCount > 0 ? "Excluir tudo" : "Excluir"}
                onConfirm={handleDelete}
                onCancel={() => setProductToDelete(null)}
            />

            <Notice message={notice} />
        </div>
    )
}