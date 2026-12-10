import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react"
import { isAxiosError } from "axios"
import { Link, useNavigate } from "react-router-dom"

import { getCategories } from "../api/categories"
import { getPackagings } from "../api/packagings"
import { getProducts } from "../api/products"
import { getVariationTypes } from "../api/variationTypes"
import { createSale } from "../api/sales"
import { getCustomers } from "../api/customers"

import { Icon } from "../components/Icon"
import { Pagination } from "../components/Pagination"
import { SaleProductCard } from "../components/SaleProductCard"
import { SaleVariationPicker } from "../components/SaleVariationPicker"
import { CustomerFormModal } from "../components/CustomerFormModal"
import { CustomerPicker } from "../components/CustomerPicker"
import { ReceiptModal } from "../components/ReceiptModal"
import { CustomItemModal, type CustomItemData } from "../components/CustomItemModal"

import type { Category, Packaging, PaymentMethod, Product, Customer, Sale, VariationType } from "../types"

import { automaticCardPrice, cardUnitPrice } from "../utils/cardPrice"
import { formatCurrency, normalizeText } from "../utils/format"
import { PAYMENT_METHOD_OPTIONS } from "../utils/sales"

// an item that is not registered: it has no product, no variation and takes no stock
interface CustomPart {
    name: string
    cost: string
    registerAs: boolean
    categoryId: number | null
}

interface ItemLine {
    key: number
    // null = an unregistered item (see `custom`)
    product: Product | null
    custom?: CustomPart
    variationId: number
    quantity: string
    unitPrice: string
    isGift: boolean
}

interface PackagingLine {
    key: number
    packagingId: number
    quantity: string
}

interface PaymentLine {
    key: number
    method: PaymentMethod
    amount: string
}

const inputClass = "ui-input w-full"
const labelClass = "mb-1 block text-xs font-medium text-slate-500"

function toNumber(value: string): number {
    const number = Number(value.replace(",", "."))
    return Number.isFinite(number) ? number : 0
}

function toQuantity(value: string): number {
    return Math.floor(toNumber(value))
}

function toCents(value: number): number {
    return Math.round(value * 100)
}

function lineName(line: ItemLine): string {
    return line.product?.name ?? line.custom?.name ?? ""
}

function defaultVariationId(product: Product): number {
    const withStock = product.variations.find((variation) => variation.stock_quantity > 0)
    return (withStock ?? product.variations[0]).id
}

const PAGE_SIZE = 12

// how long cost and profit stay on the screen after the seller asks to see them
const PROFIT_VISIBLE_MS = 15000

function chipClass(active: boolean): string {
    return `shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition ${
        active
            ? "border-brand-700 bg-brand-700 text-white"
            : "border-slate-300 bg-surface text-slate-700 hover:bg-slate-50"
    }`
}

export function NewSalePage() {
    const navigate = useNavigate()
    const nextKey = useRef(1)

    const [products, setProducts] = useState<Product[]>([])
    // every category of the store, also the ones without products (for a new store)
    const [allCategories, setAllCategories] = useState<Category[]>([])
    const [variationTypes, setVariationTypes] = useState<VariationType[]>([])
    const [pickerProduct, setPickerProduct] = useState<Product | null>(null)
    const [packagings, setPackagings] = useState<Packaging[]>([])
    const [customers, setCustomers] = useState<Customer[]>([])
    const [loadError, setLoadError] = useState<string | null>(null)

    const [search, setSearch] = useState("")
    const [categoryId, setCategoryId] = useState<number | null>(null)
    const [page, setPage] = useState(1)
    const [items, setItems] = useState<ItemLine[]>([])
    const [usedPackagings, setUsedPackagings] = useState<PackagingLine[]>([])
    const [payments, setPayments] = useState<PaymentLine[]>([])
    const [customer, setCustomer] = useState<Customer | null>(null)
    const [showCustomerForm, setShowCustomerForm] = useState(false)
    const [showCustomItem, setShowCustomItem] = useState(false)
    // cost and profit are hidden: the screen is often in sight of the customers
    const [showProfit, setShowProfit] = useState(false)

    // a discount on the whole sale (loyalty benefit, first purchase, a deal with the customer)
    const [discountMode, setDiscountMode] = useState<"percent" | "amount">("percent")
    const [discountText, setDiscountText] = useState("")
    // the discount is the customer's loyalty benefit: finishing the sale uses it up
    const [usingLoyalty, setUsingLoyalty] = useState(false)

    const [error, setError] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    // the sale just saved: its receipt is shown before going back to the list
    const [createdSale, setCreatedSale] = useState<Sale | null>(null)
    const [panelOpen, setPanelOpen] = useState(false)

    const [scanMessage, setScanMessage] = useState<{ ok: boolean; text: string } | null>(null)
    const searchRef = useRef<HTMLInputElement>(null)

    // cost and profit hide again by themselves, in case the seller forgets to
    useEffect(() => {
        if (!showProfit) return

        const timer = setTimeout(() => setShowProfit(false), PROFIT_VISIBLE_MS)
        return () => clearTimeout(timer)
    }, [showProfit])

    // the scan feedback disappears by itself
    useEffect(() => {
        if (!scanMessage) return

        const timer = setTimeout(() => setScanMessage(null), 3000)
        return () => clearTimeout(timer)
    }, [scanMessage])

    // on a computer the field is ready for the barcode reader; on a phone it would open the keyboard
    useEffect(() => {
        if (window.matchMedia("(min-width: 1024px)").matches) searchRef.current?.focus()
    }, [])

    useEffect(() => {
        async function load() {
            try {
                const [productList, packagingList, customerList, typeList, categoryList] =
                    await Promise.all([
                    getProducts(),
                    getPackagings(),
                    getCustomers(),
                    // only used to order the options; the sale still works without it
                    getVariationTypes().catch(() => []),
                    getCategories().catch(() => []),
                ])

                setProducts(productList)
                setVariationTypes(typeList)
                setAllCategories(categoryList)
                setPackagings(packagingList)
                setCustomers(customerList)
            } catch {
                setLoadError("Não foi possível carregar produtos, embalagens e clientes.")
            }
        }

        load()
    }, [])

    // ---- totals (calculated on every render, no extra state) ----
    const subtotalCents = items.reduce(
        (sum, line) =>
            line.isGift ? sum : sum + toCents(toNumber(line.unitPrice)) * toQuantity(line.quantity),
        0,
    )

    // the discount, in cents: integer math, half a cent goes up (same rule as the server)
    const discountValue = Math.max(toNumber(discountText), 0)
    const rawDiscountCents =
        discountMode === "percent"
            ? Math.floor((subtotalCents * Math.round(discountValue * 100) + 5000) / 10000)
            : toCents(discountValue)
    const discountInvalid =
        discountMode === "percent" ? discountValue > 100 : rawDiscountCents > subtotalCents
    const discountCents = discountInvalid ? 0 : rawDiscountCents
    const totalCents = subtotalCents - discountCents
    const paidCents = payments.reduce((sum, line) => sum + toCents(toNumber(line.amount)), 0)
    const remainingCents = totalCents - paidCents

    // What the customer pays on the card machine. The sale itself is saved with the cash price
    // (what the store wants to receive), so the result and the profit stay right.
    const cardSubtotalCents = items.reduce(
        (sum, line) =>
            line.isGift
                ? sum
                : sum +
                  toCents(
                      line.product
                          ? cardUnitPrice(line.product, toNumber(line.unitPrice))
                          : automaticCardPrice(toNumber(line.unitPrice)),
                  ) *
                      toQuantity(line.quantity),
        0,
    )

    // with a discount the card total follows it, in whole reais and never below the cash total
    const cardTotalCents =
        discountCents > 0 && subtotalCents > 0
            ? Math.max(
                  Math.round((cardSubtotalCents * totalCents) / subtotalCents / 100) * 100,
                  Math.ceil(totalCents / 100) * 100,
              )
            : cardSubtotalCents

    // a card payment line is part of the cash total: the machine charges the same part of the card total
    function machineCents(amountCents: number): number {
        if (totalCents <= 0) return 0

        return Math.round((amountCents * cardTotalCents) / totalCents)
    }

    const machineTotalCents = payments
        .filter((line) => line.method === "credit_card")
        .reduce((sum, line) => sum + machineCents(toCents(toNumber(line.amount))), 0)

    function unitCostOf(line: ItemLine): number | null {
        if (line.product) return line.product.cost_price

        return line.custom?.cost.trim() ? toNumber(line.custom.cost) : null
    }

    const costKnown = items.every((line) => unitCostOf(line) !== null)
    const itemsCostCents = items.reduce(
        (sum, line) => sum + toCents(unitCostOf(line) ?? 0) * toQuantity(line.quantity),
        0,
    )
    const packagingsCostCents = usedPackagings.reduce((sum, line) => {
        const packaging = packagings.find((p) => p.id === line.packagingId)
        return sum + toCents(packaging?.unit_cost ?? 0) * toQuantity(line.quantity)
    }, 0)
    const costCents = itemsCostCents + packagingsCostCents
    const profitCents = totalCents - costCents

   // ---- products ----
   const categories = [
        ...new Map(products.map((p) => [p.category.id, p.category] as const)).values(),
   ].sort((a, b) => a.name.localeCompare(b.name))

   const filteredProducts = products
        .filter((product) => categoryId === null || product.category.id === categoryId)
        .filter(
            (product) =>
                normalizeText(product.name).includes(normalizeText(search)) ||
                product.variations.some((variation) => variation.barcode?.includes(search.trim())),
        )
        // products without stock got to the end
        .sort((a, b) => Number(b.stock_quantity > 0) - Number(a.stock_quantity > 0))

    const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE))
    const currentPage = Math.min(page, totalPages)
    const visibleProducts = filteredProducts.slice(
        (currentPage - 1) * PAGE_SIZE,
        currentPage * PAGE_SIZE,
    )

    // units of each variation already in the sale (the cards use it to respect the stock)
    const inSale = new Map<number, number>()

    for (const line of items) {
        if (!line.product) continue

        inSale.set(line.variationId, (inSale.get(line.variationId) ?? 0) + toQuantity(line.quantity))
    }

    function changeSearch(value: string) {
        setSearch(value)
        setPage(1)
    }

    function changeCategory(id: number | null) {
        setCategoryId(id)
        setPage(1)
    }

    function addProduct(product: Product, variationId: number = defaultVariationId(product)) {
        const existing = items.find(
            (line) => line.product?.id === product.id && line.variationId === variationId,
        )

        if (existing) {
            updateItem(existing.key, { quantity: String(toQuantity(existing.quantity) + 1) 
            })
        } else {
            setItems((current) => [
                ...current,
                {
                    key: nextKey.current++,
                    product,
                    variationId,
                    quantity: "1",
                    unitPrice: product.price.toFixed(2),
                    isGift: false,
                },
            ])
        }
    }

    // a barcode reader types the code and presses Enter, exactly like typing it by hand
    function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key !== "Enter") return

        // Enter must never finish the sale from this field
        event.preventDefault()

        const code = event.currentTarget.value.trim()

        if (code) scanCode(code)
    }

    function scanCode(code: string) {
        for (const product of products) {
            const variation = product.variations.find((v) => v.barcode === code)

            if (!variation) continue

            const label =
                variation.name === "Padrão" ? product.name : `${product.name} (${variation.name})`
            const free = variation.stock_quantity - (inSale.get(variation.id) ?? 0)

            if (free <= 0) {
                setScanMessage({ ok: false, text: `Sem estoque de ${label}.` })
            } else {
                addProduct(product, variation.id)
                setScanMessage({ ok: true, text: `Adicionado: ${label}` })
            }

            changeSearch("")
            return
        }

        // only digits looks like an unregistered barcode; anything else was just a name search
        if (/^\d{4,}$/.test(code)) {
            setScanMessage({ ok: false, text: `Código ${code} não cadastrado.` })
            changeSearch("")
        }
    }

    function updateItem(key: number, patch: Partial<ItemLine>) {
        setItems((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)))
    }

    function removeItem(key: number) {
        setItems((current) => current.filter((line) => line.key !== key))
    }

    function changeQuantity(key: number, delta: number) {
        const line = items.find((l) => l.key === key)

        if (!line) return

        updateItem(key, { quantity: String(Math.max(1, toQuantity(line.quantity) + delta)) 
        })
    }

    function addCustomItem(data: CustomItemData) {
        setItems((current) => [
            ...current,
            {
                key: nextKey.current++,
                product: null,
                custom: {
                    name: data.name,
                    cost: data.cost,
                    registerAs: data.registerAs,
                    categoryId: data.registerAs ? data.categoryId : null,
                },
                variationId: 0,
                quantity: data.quantity,
                unitPrice: String(toNumber(data.price)),
                isGift: false,
            },
        ])
        setShowCustomItem(false)
    }

    // an unregistered item has no stock to run out of
    function stockOf(line: ItemLine): number {
        if (!line.product) return Number.POSITIVE_INFINITY

        return line.product.variations.find((v) => v.id === line.variationId)?.stock_quantity ?? 0
    }

    // ---- packagings ----
    function addPackaging(packagingId: number) {
        const existing = usedPackagings.find((line) => line.packagingId === packagingId)

        if (existing) {
            updatePackaging(existing.key, String(toQuantity(existing.quantity) + 1))
        } else {
            setUsedPackagings((current) => [
                ...current,
                { key: nextKey.current++, packagingId, quantity: "1" },
            ])
        }
    }

    function updatePackaging(key: number, quantity: string) {
        setUsedPackagings((current) =>
            current.map((line) => (line.key === key ? { ...line, quantity } : line)),
        )
    }

    function removePackaging(key: number) {
        setUsedPackagings((current) => current.filter((line) => line.key !== key))
    }

    // ---- payments ----
    function addPayment(method: PaymentMethod = "pix") {
        setPayments((current) => [
            ...current,
            {
                key: nextKey.current++,
                method,
                amount: remainingCents > 0 ? (remainingCents / 100).toFixed(2) : "",
            },
        ])
    }

    function updatePayment(key: number, patch: Partial<PaymentLine>) {
        setPayments((current) =>
            current.map((line) => (line.key === key ? { ...line, ...patch } : line)),
        )
    }

    function removePayment(key: number) {
        setPayments((current) => current.filter((line) => line.key !== key))
    }

    // ---- customer ----
    function selectCustomer(next: Customer | null) {
        setCustomer(next)
        // the benefit belongs to the customer who was chosen
        setUsingLoyalty(false)
    }

    function handleCustomerSaved(_message: string, created: Customer) {
        setCustomers((current) => [...current, created])
        selectCustomer(created)
        setShowCustomerForm(false)
    }

    // ---- discount ----
    const loyaltyOffer = customer?.loyalty?.eligible ? customer.loyalty : null

    function applyLoyaltyBenefit() {
        if (!loyaltyOffer) return

        setUsingLoyalty(true)
        setDiscountMode("percent")
        // only a suggestion: the seller can change it before finishing
        setDiscountText(loyaltyOffer.percent > 0 ? String(loyaltyOffer.percent) : "")
    }

    function clearDiscount() {
        setDiscountText("")
        setUsingLoyalty(false)
    }

    // ---- submit ----
    async function handleSubmit(event: FormEvent) {
        event.preventDefault()
        setError(null)

        if (items.length === 0) {
            setError("Adicione pelo menos um produto.")
            return
        }

        const stockUsed = new Map<number, number>()

        for (const line of items) {
            const quantity = toQuantity(line.quantity)

            if (quantity <= 0) {
                setError(`Informe a quantidade de "${lineName(line)}".`)
                return
            }

            if (toNumber(line.unitPrice) < 0) {
                setError(`O preço de "${lineName(line)}" não pode ser negativo.`)
                return
            }

            const used = (stockUsed.get(line.variationId) ?? 0) + quantity
            stockUsed.set(line.variationId, used)

            if (used > stockOf(line)) {
                setError(`Estoque insuficiente de "${lineName(line)}".`)
                return
            }
        }

        for (const line of usedPackagings) {
            const packaging = packagings.find((p) => p.id === line.packagingId)

            if (toQuantity(line.quantity) > (packaging?.stock_quantity ?? 0)) {
                setError(`Estoque insuficiente da embalagem "${packaging?.name}".`)
                return
            }
        }

        if (discountInvalid) {
            setError(
                discountMode === "percent"
                    ? "O desconto não pode passar de 100%."
                    : "O desconto não pode ser maior que o valor da venda.",
            )
            return
        }

        if (paidCents > totalCents) {
            setError("O total dos pagamentos passa do valor da venda.")
            return
        }

        if (remainingCents > 0 && !customer) {
            setError("Falta pagar uma parte: escolha o cliente para registrar como fiado.")
            return
        }

        setSaving(true)

        try {
            const created = await createSale({
                customer_id: customer?.id ?? null,
                items: items.map((line) => ({
                    quantity: toQuantity(line.quantity),
                    unit_price: toNumber(line.unitPrice),
                    is_gift: line.isGift,
                    ...(line.product
                        ? { product_id: line.product.id, variation_id: line.variationId }
                        : {
                              name: line.custom?.name,
                              unit_cost: line.custom?.cost.trim()
                                  ? toNumber(line.custom.cost)
                                  : undefined,
                              register_as_product: line.custom?.registerAs ?? false,
                              category_id: line.custom?.categoryId ?? undefined,
                          }),
                })),
                packagings: usedPackagings
                    .filter((line) => toQuantity(line.quantity) > 0)
                    .map((line) => ({
                        packaging_id: line.packagingId,
                        quantity: toQuantity(line.quantity),
                    })),
                payments: payments
                    .filter((line) => toNumber(line.amount) > 0)
                    .map((line) => ({ amount: toNumber(line.amount), method: line.method })),
                ...(discountCents > 0
                    ? discountMode === "percent"
                        ? { discount_percent: discountValue }
                        : { discount_amount: discountValue }
                    : {}),
                ...(usingLoyalty ? { use_loyalty: true } : {}),
            })

            setCreatedSale(created)
        } catch (e) {
            const detail =
                isAxiosError(e) && typeof e.response?.data?.detail === "string"
                    ? ` (${e.response.data.detail})`
                    : ""

            setError(`Não foi possível registrar a venda.${detail}`)
            setSaving(false)
        }
    }

    const itemCount = items.reduce((sum, line) => sum + toQuantity(line.quantity), 0)

    return (
        <>
        <form onSubmit={handleSubmit} className="mx-auto max-w-7xl px-4 py-6 pb-24 sm:px-8 sm:py-8 lg:pb-8">
            <div className="mb-6">
                <Link to="/sales" className="text-sm text-slate-500 hover:underline">
                    ← Vendas
                </Link>
                <h1 className="page-title">Nova venda</h1>
            </div>

            {loadError && <p className="mb-4 text-sm text-red-600">{loadError}</p>}

            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
                {/* Left: product catalog */}
                <section className="min-w-0">
                    <div className="flex gap-2">
                        <input
                            ref={searchRef}
                            type="search"
                            placeholder="Buscar por nome ou bipar o código de barras"
                            value={search}
                            onChange={(e) => changeSearch(e.target.value)}
                            onKeyDown={handleSearchKeyDown}
                            className={inputClass}
                        />
                        <button
                            type="button"
                            onClick={() => setShowCustomItem(true)}
                            className="btn btn-secondary shrink-0"
                        >
                            + Item avulso
                        </button>
                    </div>

                    {scanMessage && (
                        <p
                            role="status"
                            className={`mt-2 rounded-lg px-3 py-2 text-sm ${
                                scanMessage.ok
                                    ? "bg-emerald-50 text-emerald-800"
                                    : "bg-red-50 text-red-700"
                            }`}
                        >
                            {scanMessage.text}
                        </p>
                    )}

                    <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        <button
                            type="button"
                            onClick={() => changeCategory(null)}
                            className={chipClass(categoryId === null)}
                        >
                            Todos
                        </button>
                        {categories.map((category) => (
                            <button
                                key={category.id}
                                type="button"
                                onClick={() => changeCategory(category.id)}
                                className={chipClass(categoryId === category.id)}
                            >
                                {category.name}
                            </button>
                        ))}
                    </div>

                    <p className="mt-3 text-xs text-slate-500">
                        {filteredProducts.length}{" "}
                        {filteredProducts.length === 1 ? "produto" : "produtos"} · toque para
                        adicionar à venda
                    </p>

                    {filteredProducts.length === 0 ? (
                        <p className="empty-state mt-3">Nenhum produto encontrado.</p>
                    ) : (
                        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
                            {visibleProducts.map((product) => (
                                <li key={product.id} className="flex">
                                    <SaleProductCard
                                        product={product}
                                        inSale={inSale}
                                        onAdd={addProduct}
                                        onPick={setPickerProduct}
                                    />
                                </li>
                            ))}
                        </ul>
                    )}

                    <Pagination page={currentPage} totalPages={totalPages} onChange={setPage} />
                </section>

                {/* Right: the current sale */}
                <aside
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setPanelOpen(false)
                    }}
                    className={`lg:sticky lg:top-20 ${
                        panelOpen
                            ? "max-lg:fixed max-lg:inset-0 max-lg:z-40 max-lg:flex max-lg:items-end max-lg:bg-slate-900/40"
                            : "max-lg:hidden"
                    }`}
                >
                    <div className="card flex flex-col max-lg:max-h-[92dvh] max-lg:w-full max-lg:rounded-b-none lg:max-h-[calc(100vh-6.5rem)]">
                        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
                            <h2 className="text-base font-semibold text-slate-900">Venda atual</h2>
                            <div className="flex items-center gap-3">
                                <span className="badge bg-brand-50 text-brand-700">
                                    {itemCount} {itemCount === 1 ? "item" : "itens"}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setPanelOpen(false)}
                                    className="text-sm font-medium text-slate-500 hover:underline lg:hidden"
                                >
                                    Fechar
                                </button>
                            </div>
                        </div>

                        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
                            {/* Items */}
                            <section>
                                {items.length === 0 ? (
                                    <p className="py-4 text-center text-sm text-slate-500">
                                        Nenhum produto adicionado.
                                    </p>
                                ) : (
                                    <ul className="space-y-3">
                                        {items.map((line) => {
                                            const stock = stockOf(line)
                                            const lineTotal = line.isGift
                                                ? 0
                                                : (toCents(toNumber(line.unitPrice)) *
                                                      toQuantity(line.quantity)) /
                                                  100

                                            return (
                                                <li
                                                    key={line.key}
                                                    className="rounded-lg border border-slate-200 p-3"
                                                >
                                                    <div className="flex items-start justify-between gap-3">
                                                        <div className="min-w-0">
                                                            <p className="font-medium text-slate-900">
                                                                {lineName(line)}
                                                            </p>
                                                            {!line.product ? (
                                                                <p className="text-xs text-slate-500">
                                                                    Item avulso
                                                                    {line.custom?.registerAs
                                                                        ? " · será cadastrado como produto (estoque 0)"
                                                                        : " · sem estoque"}
                                                                </p>
                                                            ) : line.product.variations.length > 1 ? (
                                                                <select
                                                                    value={line.variationId}
                                                                    onChange={(e) =>
                                                                        updateItem(line.key, {
                                                                            variationId: Number(
                                                                                e.target.value,
                                                                            ),
                                                                        })
                                                                    }
                                                                    className="ui-input mt-1 px-2"
                                                                >
                                                                    {line.product.variations.map(
                                                                        (variation) => (
                                                                            <option
                                                                                key={variation.id}
                                                                                value={variation.id}
                                                                            >
                                                                                {variation.name} (
                                                                                {variation.stock_quantity}
                                                                                )
                                                                            </option>
                                                                        ),
                                                                    )}
                                                                </select>
                                                            ) : (
                                                                <p className="text-xs text-slate-500">
                                                                    {stock} em estoque
                                                                </p>
                                                            )}
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => removeItem(line.key)}
                                                            className="-my-1 rounded-md px-2 py-1.5 text-sm font-medium text-red-600 transition hover:bg-red-50"
                                                        >
                                                            Remover
                                                        </button>
                                                    </div>

                                                    <div className="mt-3 grid grid-cols-2 gap-3">
                                                        <div>
                                                            <label className={labelClass}>
                                                                Quantidade
                                                            </label>
                                                            <div className="flex items-center gap-1">
                                                                <button
                                                                    type="button"
                                                                    aria-label="Diminuir quantidade"
                                                                    disabled={toQuantity(line.quantity) <= 1}
                                                                    onClick={() => changeQuantity(line.key, -1)}
                                                                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 text-lg text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                                                >
                                                                    −
                                                                </button>
                                                                <input
                                                                    type="number"
                                                                    min="1"
                                                                    step="1"
                                                                    value={line.quantity}
                                                                    onChange={(e) =>
                                                                        updateItem(line.key, {
                                                                            quantity: e.target.value,
                                                                        })
                                                                    }
                                                                    className="ui-input w-full min-w-0 px-1 text-center"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    aria-label="Aumentar quantidade"
                                                                    disabled={toQuantity(line.quantity) >= stock}
                                                                    onClick={() => changeQuantity(line.key, 1)}
                                                                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 text-lg text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                                                                >
                                                                    +
                                                                </button>
                                                            </div>
                                                        </div>
                                                        <div>
                                                            <label className={labelClass}>
                                                                Preço unitário
                                                            </label>
                                                            <input
                                                                type="number"
                                                                min="0"
                                                                step="0.01"
                                                                value={line.unitPrice}
                                                                disabled={line.isGift}
                                                                onChange={(e) =>
                                                                    updateItem(line.key, {
                                                                        unitPrice: e.target.value,
                                                                    })
                                                                }
                                                                className={inputClass}
                                                            />
                                                        </div>
                                                    </div>

                                                    <div className="mt-3 flex items-center justify-between">
                                                        {line.product ? (
                                                        <label className="flex items-center gap-2 text-sm text-slate-700">
                                                            <input
                                                                type="checkbox"
                                                                checked={line.isGift}
                                                                onChange={(e) =>
                                                                    updateItem(line.key, {
                                                                        isGift: e.target.checked,
                                                                    })
                                                                }
                                                            />
                                                            Brinde
                                                        </label>
                                                        ) : (
                                                            <span />
                                                        )}
                                                        <p className="text-sm font-semibold tabular-nums text-slate-900">
                                                            {formatCurrency(lineTotal)}
                                                        </p>
                                                    </div>

                                                    {toQuantity(line.quantity) > stock && (
                                                        <p className="mt-2 text-xs text-red-600">
                                                            Só há {stock} em estoque.
                                                        </p>
                                                    )}
                                                </li>
                                            )
                                        })}
                                    </ul>
                                )}
                            </section>

                            {/* Packagings */}
                            <section>
                                <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                                    Embalagens usadas (opcional)
                                </h3>

                                <select
                                    value=""
                                    onChange={(e) => {
                                        if (e.target.value) addPackaging(Number(e.target.value))
                                    }}
                                    className={inputClass}
                                >
                                    <option value="">Adicionar embalagem...</option>
                                    {packagings.map((packaging) => (
                                        <option
                                            key={packaging.id}
                                            value={packaging.id}
                                            disabled={packaging.stock_quantity <= 0}
                                        >
                                            {packaging.name} ({packaging.stock_quantity} em estoque)
                                        </option>
                                    ))}
                                </select>

                                {usedPackagings.length > 0 && (
                                    <ul className="mt-3 space-y-2">
                                        {usedPackagings.map((line) => {
                                            const packaging = packagings.find(
                                                (p) => p.id === line.packagingId,
                                            )

                                            return (
                                                <li
                                                    key={line.key}
                                                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2"
                                                >
                                                    <span className="min-w-0 truncate text-sm text-slate-900">
                                                        {packaging?.name}
                                                    </span>
                                                    <div className="flex shrink-0 items-center gap-2">
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            step="1"
                                                            value={line.quantity}
                                                            onChange={(e) =>
                                                                updatePackaging(
                                                                    line.key,
                                                                    e.target.value,
                                                                )
                                                            }
                                                            className="ui-input w-16 px-2"
                                                            aria-label="Quantidade de embalagens"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => removePackaging(line.key)}
                                                            className="rounded-md px-2 py-1.5 text-sm font-medium text-red-600 transition hover:bg-red-50"
                                                        >
                                                            Remover
                                                        </button>
                                                    </div>
                                                </li>
                                            )
                                        })}
                                    </ul>
                                )}
                            </section>

                            {/* Customer */}
                            <section>
                                <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                                    Cliente (obrigatório se for fiado)
                                </h3>
                                <CustomerPicker
                                    customers={customers}
                                    selected={customer}
                                    onSelect={selectCustomer}
                                    onNewCustomer={() => setShowCustomerForm(true)}
                                />
                            </section>

                            {/* Discount */}
                            <section>
                                <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                                    Desconto na venda (opcional)
                                </h3>

                                {loyaltyOffer && !usingLoyalty && (
                                    <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                                        <p>
                                            <strong>{customer?.name}</strong> atingiu a meta de
                                            fidelidade e tem direito a um desconto
                                            {loyaltyOffer.percent > 0 &&
                                                ` (sugestão: ${loyaltyOffer.percent}%)`}
                                            .
                                        </p>
                                        <button
                                            type="button"
                                            onClick={applyLoyaltyBenefit}
                                            className="btn btn-secondary btn-sm mt-2"
                                        >
                                            Dar o benefício
                                        </button>
                                    </div>
                                )}

                                {usingLoyalty && (
                                    <p className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
                                        Benefício de fidelidade: ao finalizar, a contagem de{" "}
                                        {customer?.name} volta a zero. Você pode mudar o valor do
                                        desconto abaixo.
                                    </p>
                                )}

                                <div className="flex items-center gap-2">
                                    <div
                                        className="flex shrink-0 overflow-hidden rounded-lg border border-slate-300 text-sm font-medium"
                                        role="group"
                                        aria-label="Tipo de desconto"
                                    >
                                        {(
                                            [
                                                ["percent", "%"],
                                                ["amount", "R$"],
                                            ] as const
                                        ).map(([value, label]) => (
                                            <button
                                                key={value}
                                                type="button"
                                                aria-pressed={discountMode === value}
                                                onClick={() => setDiscountMode(value)}
                                                className={`px-3 py-2 transition ${
                                                    discountMode === value
                                                        ? "bg-brand-700 text-white"
                                                        : "bg-surface text-slate-700 hover:bg-slate-50"
                                                }`}
                                            >
                                                {label}
                                            </button>
                                        ))}
                                    </div>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        inputMode="decimal"
                                        placeholder={discountMode === "percent" ? "Ex.: 10" : "Ex.: 20,00"}
                                        value={discountText}
                                        onChange={(e) => setDiscountText(e.target.value)}
                                        className={inputClass}
                                        aria-label="Valor do desconto"
                                    />
                                    {discountText !== "" && (
                                        <button
                                            type="button"
                                            onClick={clearDiscount}
                                            aria-label="Remover desconto"
                                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-lg text-red-600 transition hover:bg-red-50"
                                        >
                                            ×
                                        </button>
                                    )}
                                </div>

                                {discountInvalid ? (
                                    <p className="mt-1 text-xs text-red-600">
                                        {discountMode === "percent"
                                            ? "O desconto não pode passar de 100%."
                                            : "O desconto não pode ser maior que o valor da venda."}
                                    </p>
                                ) : (
                                    discountCents > 0 && (
                                        <p className="mt-1 text-xs text-slate-500">
                                            Desconto de {formatCurrency(discountCents / 100)} sobre{" "}
                                            {formatCurrency(subtotalCents / 100)}.
                                        </p>
                                    )
                                )}
                            </section>

                            {/* Payments */}
                            <section>
                                <h3 className="mb-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                                    Pagamento
                                </h3>

                                <div className="mb-3 flex flex-wrap gap-2">
                                    {PAYMENT_METHOD_OPTIONS.map(([value, label]) => (
                                        <button
                                            key={value}
                                            type="button"
                                            disabled={remainingCents <= 0}
                                            onClick={() => addPayment(value)}
                                            className="rounded-full border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:border-brand-600 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-40"
                                        >
                                            + {label}
                                        </button>
                                    ))}
                                </div>

                                {payments.length === 0 ? (
                                    <p className="rounded-lg border border-dashed border-slate-300 p-3 text-center text-sm text-slate-500">
                                        Nenhum pagamento: a venda inteira fica como fiado.
                                    </p>
                                ) : (
                                    <ul className="space-y-2">
                                        {payments.map((line) => (
                                            <li
                                                key={line.key}
                                                className="grid grid-cols-[1fr_1fr_auto] items-center gap-2"
                                            >
                                                <select
                                                    value={line.method}
                                                    onChange={(e) =>
                                                        updatePayment(line.key, {
                                                            method: e.target.value as PaymentMethod,
                                                        })
                                                    }
                                                    className={inputClass}
                                                >
                                                    {PAYMENT_METHOD_OPTIONS.map(([value, label]) => (
                                                        <option key={value} value={value}>
                                                            {label}
                                                        </option>
                                                    ))}
                                                </select>
                                                <input
                                                    type="number"
                                                    min="0.01"
                                                    step="0.01"
                                                    value={line.amount}
                                                    onChange={(e) =>
                                                        updatePayment(line.key, {
                                                            amount: e.target.value,
                                                        })
                                                    }
                                                    className={inputClass}
                                                    aria-label="Valor pago"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => removePayment(line.key)}
                                                    aria-label="Remover pagamento"
                                                    className="flex h-9 w-9 items-center justify-center rounded-md text-lg text-red-600 transition hover:bg-red-50"
                                                >
                                                    ×
                                                </button>
                                                {line.method === "credit_card" && toNumber(line.amount) > 0 && (
                                                    <p className="col-span-3 rounded-lg border border-brand-100 bg-brand-50 px-3 py-2 text-sm text-slate-800">
                                                        Passe{" "}
                                                        <strong className="tabular-nums">
                                                            {formatCurrency(
                                                                machineCents(toCents(toNumber(line.amount))) / 100,
                                                            )}
                                                        </strong>{" "}
                                                        na maquininha. A loja registra{" "}
                                                        {formatCurrency(toNumber(line.amount))}.
                                                    </p>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </section>
                        </div>

                        {/* Summary + finish button, always visible at the bottom of the panel */}
                        <div className="space-y-3 border-t border-slate-100 p-4">
                            <dl className="space-y-1 text-sm">
                                <div className="flex items-center justify-between">
                                    <dt className="text-slate-500">Custo e lucro</dt>
                                    <dd>
                                        <button
                                            type="button"
                                            onClick={() => setShowProfit((current) => !current)}
                                            aria-pressed={showProfit}
                                            className="-my-1 flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                                        >
                                            <Icon name={showProfit ? "eyeOff" : "eye"} className="h-4 w-4" />
                                            {showProfit ? "Ocultar" : "Mostrar"}
                                        </button>
                                    </dd>
                                </div>
                                {showProfit && (
                                    <>
                                        <div className="flex justify-between">
                                            <dt className="text-slate-500">Custo</dt>
                                            <dd className="tabular-nums text-slate-700">
                                                {costKnown ? formatCurrency(costCents / 100) : "—"}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between">
                                            <dt className="text-slate-500">Lucro estimado</dt>
                                            <dd
                                                className={`font-medium tabular-nums ${
                                                    !costKnown
                                                        ? "text-slate-400"
                                                        : profitCents >= 0
                                                          ? "text-emerald-700"
                                                          : "text-red-700"
                                                }`}
                                            >
                                                {costKnown ? formatCurrency(profitCents / 100) : "Sem custo"}
                                            </dd>
                                        </div>
                                    </>
                                )}
                                {discountCents > 0 && (
                                    <>
                                        <div className="flex justify-between border-t border-slate-100 pt-2">
                                            <dt className="text-slate-500">Subtotal</dt>
                                            <dd className="tabular-nums text-slate-700">
                                                {formatCurrency(subtotalCents / 100)}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between">
                                            <dt className="text-slate-500">Desconto</dt>
                                            <dd className="font-medium tabular-nums text-emerald-700">
                                                − {formatCurrency(discountCents / 100)}
                                            </dd>
                                        </div>
                                    </>
                                )}
                                <div className="flex items-baseline justify-between border-t border-slate-100 pt-2">
                                    <dt className="font-medium text-slate-700">Total</dt>
                                    <dd className="text-xl font-semibold tabular-nums text-slate-900">
                                        {formatCurrency(totalCents / 100)}
                                    </dd>
                                </div>
                                {machineTotalCents > 0 && (
                                    <div className="flex items-baseline justify-between rounded-md bg-brand-50 px-2 py-1.5">
                                        <dt className="font-medium text-brand-800">Cobrar no cartão</dt>
                                        <dd className="text-lg font-semibold tabular-nums text-brand-800">
                                            {formatCurrency(machineTotalCents / 100)}
                                        </dd>
                                    </div>
                                )}
                                <div className="flex justify-between">
                                    <dt className="text-slate-500">Pago</dt>
                                    <dd className="font-medium tabular-nums text-slate-900">
                                        {formatCurrency(paidCents / 100)}
                                    </dd>
                                </div>
                                {remainingCents > 0 && (
                                    <div className="flex justify-between rounded-md bg-amber-50 px-2 py-1.5">
                                        <dt className="text-amber-800">Falta pagar · fica como fiado</dt>
                                        <dd className="font-medium tabular-nums text-amber-800">
                                            {formatCurrency(remainingCents / 100)}
                                        </dd>
                                    </div>
                                )}
                                {remainingCents < 0 && (
                                    <p className="text-red-600">Pagamentos passam do total.</p>
                                )}
                            </dl>

                            {showProfit && !costKnown && items.length > 0 && (
                                <p className="text-xs text-slate-500">
                                    Algum produto está sem preço de custo, então o lucro não é
                                    calculado.
                                </p>
                            )}

                            {error && <p className="text-sm text-red-600">{error}</p>}

                            <button
                                type="submit"
                                disabled={saving}
                                className="btn btn-primary w-full justify-between py-2.5"
                            >
                                <span>{saving ? "Registrando..." : "Finalizar venda"}</span>
                                <span className="tabular-nums">
                                    {formatCurrency(totalCents / 100)}
                                </span>
                            </button>
                        </div>
                    </div>
                </aside>
            </div>
            {/* Mobile: bar that opens the sale panel */}
            <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-surface p-3 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] lg:hidden">
                <button
                    type="button"
                    onClick={() => setPanelOpen(true)}
                    className="btn btn-primary flex w-full items-center justify-between"
                >
                    <span>
                        {itemCount} {itemCount === 1 ? "item" : "itens"} · Ver venda
                    </span>
                    <span className="tabular-nums">{formatCurrency(totalCents / 100)}</span>
                </button>
            </div>
        </form>

        {/* Outside the <form>: the customer form has its own <form>, and saving it must not finish the sale */}
        <CustomItemModal
            open={showCustomItem}
            categories={allCategories}
            onClose={() => setShowCustomItem(false)}
            onAdd={addCustomItem}
        />

        <CustomerFormModal
            open={showCustomerForm}
            customer={null}
            onClose={() => setShowCustomerForm(false)}
            onSaved={handleCustomerSaved}
        />

        {createdSale && (
            <ReceiptModal sale={createdSale} onClose={() => navigate("/sales")} />
        )}

        {pickerProduct && (
            <SaleVariationPicker
                product={pickerProduct}
                types={variationTypes}
                inSale={inSale}
                onAdd={(variationId) => {
                    addProduct(pickerProduct, variationId)
                    setPickerProduct(null)
                }}
                onClose={() => setPickerProduct(null)}
            />
        )}
        </>
    )
}