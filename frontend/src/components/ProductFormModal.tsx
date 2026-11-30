import { useEffect, useMemo, useState, type FormEvent } from "react"
import { 
    createProduct,
    deleteProductImage,
    updateProduct,
    uploadProductImage,
} from "../api/products"
import { Link, useNavigate } from "react-router-dom"
import { countCombinations, generateGroups, type GenerationGroups } from "../api/variations"
import { getVariationTypes } from "../api/variationTypes"
import { getImageUrl } from "../utils/image"
import { useDemo } from "../hooks/useDemo"
import { automaticCardPrice, CARD_SURCHARGE_PERCENT } from "../utils/cardPrice"
import { describeGroups, hasNoVariations, totalStock } from "../utils/variations"
import { barcodeErrorMessage, ignoreEnter } from "../utils/barcode"
import type { Category, Product, VariationType } from "../types"
import { Modal } from "./Modal"
import { VariationGeneratorModal } from "./VariationGeneratorModal"

interface ProductFormModalProps {
    open: boolean
    product: Product | null
    categories: Category[]
    defaultCategoryId: number
    onClose: () => void
    onSaved: (message: string) => void
}

interface FormState {
    name: string
    description: string
    price: string
    cost_price: string
    stock_quantity: string
    minimum_stock: string
    // no field for it anymore (variations replaced it); kept so editing never erases old values
    size: string
    barcode: string
    expiration_date: string | null
    category_id: number
}

const inputClass = "ui-input w-full"
const labelClass = "ui-label"

const MAX_IMAGE_SIZE = 5 * 1024 * 1024
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"]

function buildInitialState(product: Product | null, defaultCategoryId: number) : FormState {
    if (product) {
        return {
            name: product.name,
            description: product.description ?? "",
            price: String(product.price),
            cost_price: product.cost_price === null ? "" : String(product.cost_price),
            stock_quantity: "",
            minimum_stock: String(product.minimum_stock),
            size: product.size ?? "",
            barcode: product.variations.length === 1 ? (product.variations[0].barcode ?? "") : "",
            expiration_date: product.expiration_date,
            category_id: product.category.id,            
        }
    }

    return {
        name: "",
        description: "",
        price: "",
        cost_price: "",
        stock_quantity: "",
        minimum_stock: "",
        size: "",
        barcode: "",
        expiration_date: null,
        category_id: defaultCategoryId,
    }
}

export function ProductFormModal({
    open,
    product,
    categories,
    defaultCategoryId,
    onClose,
    onSaved,
}: ProductFormModalProps) {
    const [form, setForm] = useState<FormState>(() =>
    buildInitialState(product, defaultCategoryId),
    )
    const [error, setError] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)
    const navigate = useNavigate()

    // a new product can already be registered with its variations (Tamanho x Cor...): they are
    // chosen here and created right after the product is saved
    const [variationSelection, setVariationSelection] = useState<GenerationGroups | null>(null)
    const [variationTypes, setVariationTypes] = useState<VariationType[]>([])
    const [showGenerator, setShowGenerator] = useState(false)

    const [imageFile, setImageFile] = useState<File | null>(null)
    const [removeImage, setRemoveImage] = useState(false)
    // in the public demo photos are not saved (the products already come with drawings)
    const demo = useDemo()

    // the card price starts automatic (cash + surcharge, live while typing); typing in the field
    // turns it into a value of its own, and "Voltar ao automático" undoes that
    const [cardManual, setCardManual] = useState(false)
    const [cardPrice, setCardPrice] = useState("")

    const previewUrl = useMemo(
        () => (imageFile ? URL.createObjectURL(imageFile): null),
        [imageFile],
    )

    useEffect(() => {
        return () => {
            if (previewUrl) URL.revokeObjectURL(previewUrl)
        }
    }, [previewUrl])

    const showImage = previewUrl ?? (removeImage ? null : getImageUrl(product?.image_url ?? null))

    useEffect(() => {
        if (open) {
            setForm(buildInitialState(product, defaultCategoryId))
            setError(null)
            setSaving(false)
            setImageFile(null)
            setRemoveImage(false)
            setVariationSelection(null)
            setShowGenerator(false)
            setCardManual(product?.card_price != null)
            setCardPrice(product?.card_price != null ? String(product.card_price) : "")
        }
    }, [open, product, defaultCategoryId])

    const autoCard = automaticCardPrice(Number(form.price))
    const cardShown = cardManual ? cardPrice : autoCard > 0 ? String(autoCard) : ""
    const cardBelowCash =
        cardManual && cardPrice !== "" && Number(cardPrice) < Number(form.price)
    // what goes to the API: nothing when it is the automatic value, so it keeps following the price
    const cardToSave =
        cardManual && cardPrice !== "" && Number(cardPrice) !== autoCard ? Number(cardPrice) : null

    const hasDraft = variationSelection !== null && variationSelection.length > 0
    const draftCount = hasDraft ? countCombinations(variationSelection) : 0
    const draftSummary = hasDraft ? describeGroups(variationSelection, variationTypes) : ""

    async function openGenerator() {
        setError(null)

        try {
            setVariationTypes(await getVariationTypes())
        } catch {
            setError("Não foi possível carregar os tipos de variação.")
            return
        }

        setShowGenerator(true)
    }

    function handleFileChange(file: File | null) {
        setError(null)
        
        if (!file) {
            setImageFile(null)
            return
        }

        if (!ACCEPTED_TYPES.includes(file.type)) {
            setError("Use uma imagem JPEG, PNG ou WebP.")
            return
        }

        if (file.size > MAX_IMAGE_SIZE) {
            setError("A imagem deve ter no máximo 5 MB.")
            return
        }

        setImageFile(file)
        setRemoveImage(false)
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault()

        if (saving) return

        setError(null)

        if (cardBelowCash) {
            setError("O preço no cartão não pode ser menor que o preço à vista.")
            return
        }

        setSaving(true)

        let saved: Product

        try {
            if (product) {
                saved = await updateProduct(product.id, {
                    name: form.name,
                    description: form.description || null,
                    price: Number(form.price),
                    cost_price: Number(form.cost_price),
                    card_price: cardToSave,
                    minimum_stock: Number(form.minimum_stock),
                    size: form.size || null,
                    category_id: form.category_id,
                    // with several variations the code belongs to each one (see Lotes)
                    ...(product.variations.length === 1
                        ? { barcode: form.barcode.trim() || null }
                        : {}),
                })
            } else {
                saved = await createProduct({
                    name: form.name,
                    description: form.description || null,
                    price: Number(form.price),
                    cost_price: Number(form.cost_price),
                    card_price: cardToSave,
                    // with variations the stock is launched in each one afterwards
                    stock_quantity: hasDraft ? 0 : Number(form.stock_quantity),
                    minimum_stock: Number(form.minimum_stock),
                    size: form.size || null,
                    expiration_date: hasDraft ? null : form.expiration_date,
                    category_id: form.category_id,
                    barcode: hasDraft ? null : form.barcode.trim() || null,
                })
            }
        } catch (e) {
            setSaving(false)
            setError(
                barcodeErrorMessage(e) ??
                    (product
                        ? "Não foi possível atualizar o produto."
                        : "Não foi possível criar o produto."),
            )
            return
        }

        let message = product ? "Produto atualizado." : "Produto criado."

        try {
            if (demo) {
                // nothing to send: the demo server would refuse it
            } else if (imageFile) {
                await uploadProductImage(saved.id, imageFile)
            } else if (removeImage && product?.image_url) {
                await deleteProductImage(saved.id)
            }
        } catch {
            message += " Mas não foi possível enviar a foto."
        }

        if (!product && hasDraft && variationSelection) {
            try {
                const result = await generateGroups(saved.id, variationSelection)

                // the next step is to launch the stock of each variant: take the user there
                navigate(`/products/${saved.id}/variants`, {
                    state: {
                        notice: `${message} ${result.created} variantes criadas. Agora lance o estoque de cada uma.`,
                        openBulk: true,
                    },
                })
                return
            } catch {
                message +=
                    ' Mas não foi possível criar as variações: abra o produto e use "Adicionar variações".'
            }
        }

        setSaving(false)
        onSaved(message)
    }

    return (
        <>
        <Modal
            open={open}
            title={product ? "Editar produto" : "Novo produto"}
            // Escape belongs to the generator while it is open
            onClose={showGenerator ? () => undefined : onClose}
        >
            <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                    <label className={labelClass}>Nome</label>
                    <input 
                        type="text"
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        required
                        className={inputClass}
                    />
                </div>

                <div>
                    <label className={labelClass}>Categoria</label>
                    <select
                        value={form.category_id}
                        onChange={(e) => setForm({ ...form, category_id: Number(e.target.value) })}
                        required
                        className={inputClass}
                    >
                        <option value={0} disabled>
                            Selecione
                        </option>
                        {categories.map((category) => (
                            <option key={category.id} value={category.id}>
                                {category.name}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="sm:col-span-2">
                    <label className={labelClass}>Descrição</label>
                    <input
                        type="text"
                        value={form.description}
                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                        className={inputClass}
                    />
                </div>

                <div>
                    <label className={labelClass}>Preço à vista</label>
                    <input 
                        type="number"
                        step="0.01"
                        placeholder="0"
                        value={form.price}
                        onChange={(e) => setForm({ ...form, price: e.target.value })}
                        required
                        className={inputClass}
                    />
                </div>

                <div>
                    <label className={labelClass}>Custo (quanto você pagou)</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0"
                        value={form.cost_price}
                        onChange={(e) => setForm({ ...form, cost_price: e.target.value })}
                        required
                        className={inputClass}
                    />
                </div>

                <div className="sm:col-span-2">
                    <label className={labelClass}>Preço no cartão</label>
                    <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0"
                        value={cardShown}
                        onChange={(e) => {
                            setCardManual(true)
                            setCardPrice(e.target.value)
                        }}
                        // emptying the field goes back to the automatic value
                        onBlur={() => {
                            if (cardManual && cardPrice === "") setCardManual(false)
                        }}
                        className={inputClass}
                    />
                    {cardBelowCash ? (
                        <p className="mt-1 text-xs text-red-600">
                            O preço no cartão não pode ser menor que o à vista.
                        </p>
                    ) : cardManual ? (
                        <p className="mt-1 text-xs text-slate-500">
                            Valor editado por você.{" "}
                            <button
                                type="button"
                                onClick={() => {
                                    setCardManual(false)
                                    setCardPrice("")
                                }}
                                className="font-medium text-brand-700 hover:text-brand-800"
                            >
                                Voltar ao automático{autoCard > 0 ? ` (R$ ${autoCard})` : ""}
                            </button>
                        </p>
                    ) : (
                        <p className="mt-1 text-xs text-slate-500">
                            Calculado sozinho: à vista + {CARD_SURCHARGE_PERCENT}%, arredondado.
                            Se precisar, é só editar.
                        </p>
                    )}
                </div>

                <div className="rounded-xl border border-slate-200 p-3 sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900">Variações</p>
                            <p className="text-xs text-slate-500">
                                {!product
                                    ? hasDraft
                                        ? `${draftCount} variantes: ${draftSummary}. Depois de salvar, você lança o estoque de todas de uma vez.`
                                        : "Tamanho, cor, sabor... Escolha agora e o produto já nasce com todas as combinações."
                                    : hasNoVariations(product)
                                      ? "Este produto ainda não tem variações."
                                      : `${product.variations.length} variantes · ${totalStock(product.variations)} unidades`}
                            </p>
                        </div>

                        {product ? (
                            <Link
                                to={`/products/${product.id}/variants`}
                                onClick={onClose}
                                className="btn btn-secondary btn-sm"
                            >
                                {hasNoVariations(product) ? "Adicionar variações" : "Gerenciar variações"}
                            </Link>
                        ) : (
                            <div className="flex gap-2">
                                {hasDraft && (
                                    <button
                                        type="button"
                                        onClick={() => setVariationSelection(null)}
                                        className="btn btn-ghost btn-sm"
                                    >
                                        Remover
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={openGenerator}
                                    className={`btn btn-sm ${hasDraft ? "btn-secondary" : "btn-primary"}`}
                                >
                                    {hasDraft ? "Editar" : "Adicionar variações"}
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {hasDraft ? (
                    <p className="text-sm text-slate-500 sm:col-span-2">
                        Com variações, o código de barras e o estoque ficam em cada variante.
                    </p>
                ) : !product || product.variations.length === 1 ? (
                    <div className="sm:col-span-2">
                        <label className={labelClass}>Código de barras (opcional)</label>
                        <input
                            type="text"
                            value={form.barcode}
                            onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                            onKeyDown={ignoreEnter}
                            maxLength={50}
                            placeholder="Bipe com o leitor ou digite o código"
                            className={inputClass}
                        />
                    </div>
                ) : (
                    <p className="text-sm text-slate-500 sm:col-span-2">
                        Este produto tem várias variações: o código de barras fica em cada uma, na
                        tela de variações.
                    </p>
                )}

                {!product && !hasDraft && (
                    <div>
                        <label className={labelClass}>Estoque inicial</label>
                        <input
                            type="number"
                            placeholder="0"
                            value={form.stock_quantity}
                            onChange={(e) => setForm({ ...form, stock_quantity: e.target.value })}
                            className={inputClass}
                        />
                    </div>
                )}

                <div>
                    <label className={labelClass}>Estoque mínimo</label>
                    <input
                        type="number"
                        placeholder="0"
                        value={form.minimum_stock}
                        onChange={(e) => setForm({ ...form, minimum_stock: e.target.value })}
                        className={inputClass}
                    />
                </div>

                {!product && !hasDraft && (
                    <div>
                        <label className={labelClass}>Validade do estoque inicial</label>
                        <input
                            type="date"
                            value={form.expiration_date ?? ""}
                            onChange={(e) =>
                                setForm({ ...form, expiration_date: e.target.value || null })
                            }
                            className={inputClass}
                        />
                    </div>
                )}

                <div className="sm:col-span-2">
                    <label className={labelClass}>Foto (opcional)</label>
                    <div className="flex items-center gap-4">
                        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-400">
                            {showImage ? (
                                <img
                                    src={showImage}
                                    alt="Pré-visualização"
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                "Sem foto"
                            )}
                        </div>
                        <div className="space-y-2">
                            <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                                className="block w-full text-sm text-slate-600 file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-lg file:border file:border-slate-300 file:bg-surface file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700 file:shadow-xs hover:file:bg-slate-50"
                            />
                            {product?.image_url && !removeImage && !imageFile && (
                                <button
                                    type="button"
                                    onClick={() => setRemoveImage(true)}
                                    className="-my-1 rounded-md px-2 py-1.5 text-sm font-medium text-red-600 transition hover:bg-red-50"
                                >
                                    Remover foto atual
                                </button>
                            )}
                            {removeImage && (
                                <p className="text-xs text-slate-500">
                                    A foto será removida ao salvar.
                                </p>
                            )}
                            {demo && (imageFile || removeImage) && (
                                <p className="max-w-xs text-xs text-amber-800">
                                    Na demonstração a foto não fica salva. No sistema de verdade
                                    ela é guardada no produto.
                                </p>
                            )}
                        </div>
                    </div>
                </div>

                {error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}

                <div className="flex justify-end gap-3 sm:col-span-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="btn btn-ghost"
                    >
                        Cancelar
                    </button>
                    <button
                        type="submit"
                        disabled={saving}
                        className="btn btn-primary"
                    >
                        {product ? "Salvar alterações" : "Adicionar produto"}
                    </button>
                </div>
            </form>
        </Modal>

        {showGenerator && !product && (
            <VariationGeneratorModal
                product={null}
                types={variationTypes}
                initialGroups={variationSelection ?? undefined}
                onClose={() => setShowGenerator(false)}
                onTypesChanged={async () => setVariationTypes(await getVariationTypes())}
                onSelect={(groups) => {
                    setVariationSelection(groups)
                    setShowGenerator(false)
                }}
            />
        )}
        </>
    )
}
