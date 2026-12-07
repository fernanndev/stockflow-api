import { useEffect, useState, type KeyboardEvent } from "react"

import type { Category } from "../types"
import { Modal } from "./Modal"

export interface CustomItemData {
    name: string
    price: string
    quantity: string
    cost: string
    registerAs: boolean
    categoryId: number | null
}

interface CustomItemModalProps {
    open: boolean
    categories: Category[]
    onClose: () => void
    onAdd: (data: CustomItemData) => void
}

const EMPTY: CustomItemData = {
    name: "",
    price: "",
    quantity: "1",
    cost: "",
    registerAs: false,
    categoryId: null,
}

export function CustomItemModal({ open, categories, onClose, onAdd }: CustomItemModalProps) {
    const [form, setForm] = useState<CustomItemData>(EMPTY)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        if (open) {
            setForm({ ...EMPTY, categoryId: categories[0]?.id ?? null })
            setError(null)
        }
    }, [open, categories])

    function change(patch: Partial<CustomItemData>) {
        setForm((current) => ({ ...current, ...patch }))
    }

    function handleAdd() {
        const price = Number(form.price.replace(",", "."))
        const quantity = Math.floor(Number(form.quantity.replace(",", ".")))

        if (!Number.isFinite(price) || price <= 0) {
            setError("Informe o valor do item.")
            return
        }

        if (!form.name.trim()) {
            setError("Informe o nome do item, para saber depois o que foi vendido.")
            return
        }

        if (!Number.isFinite(quantity) || quantity <= 0) {
            setError("Informe a quantidade.")
            return
        }

        if (form.registerAs && form.categoryId === null) {
            setError("Escolha a categoria do novo produto.")
            return
        }

        onAdd({ ...form, name: form.name.trim() })
    }

    return (
        <Modal open={open} title="Item não cadastrado" onClose={onClose} widthClass="max-w-md">
            <div
                className="space-y-4"
                onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
                    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
                        event.preventDefault()
                        handleAdd()
                    }
                }}
            >
                <div>
                    <label htmlFor="custom-price" className="ui-label">
                        Valor
                    </label>
                    <div className="flex items-baseline gap-2 rounded-xl border border-slate-300 px-4 py-3 focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-600/20">
                        <span className="text-lg font-medium text-slate-500">R$</span>
                        <input
                            id="custom-price"
                            type="text"
                            inputMode="decimal"
                            autoFocus
                            placeholder="0,00"
                            value={form.price}
                            onChange={(e) => change({ price: e.target.value })}
                            className="w-full min-w-0 bg-transparent text-3xl font-semibold tabular-nums text-slate-900 outline-none placeholder:text-slate-300"
                        />
                    </div>
                </div>

                <div>
                    <label htmlFor="custom-name" className="ui-label">
                        Nome do item
                    </label>
                    <input
                        id="custom-name"
                        type="text"
                        maxLength={150}
                        placeholder="Ex.: Meia esportiva"
                        required
                        value={form.name}
                        onChange={(e) => change({ name: e.target.value })}
                        className="ui-input w-full"
                    />
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div>
                        <label htmlFor="custom-quantity" className="ui-label">
                            Quantidade
                        </label>
                        <input
                            id="custom-quantity"
                            type="number"
                            min="1"
                            step="1"
                            value={form.quantity}
                            onChange={(e) => change({ quantity: e.target.value })}
                            className="ui-input w-full"
                        />
                    </div>
                    <div>
                        <label htmlFor="custom-cost" className="ui-label">
                            Custo (opcional)
                        </label>
                        <input
                            id="custom-cost"
                            type="text"
                            inputMode="decimal"
                            placeholder="0,00"
                            value={form.cost}
                            onChange={(e) => change({ cost: e.target.value })}
                            className="ui-input w-full"
                        />
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 p-3">
                    <label className="flex cursor-pointer items-center justify-between gap-3">
                        <span>
                            <span className="block text-sm font-medium text-slate-900">
                                Cadastrar como novo produto
                            </span>
                            <span className="block text-xs text-slate-500">
                                Entra no catálogo com estoque 0, para você dar entrada depois.
                            </span>
                        </span>
                        <input
                            type="checkbox"
                            role="switch"
                            checked={form.registerAs}
                            onChange={(e) => change({ registerAs: e.target.checked })}
                            className="h-5 w-5 shrink-0"
                        />
                    </label>

                    {form.registerAs && (
                        <div className="mt-3">
                            <label htmlFor="custom-category" className="ui-label">
                                Categoria
                            </label>
                            {categories.length === 0 ? (
                                <p className="text-xs text-red-600">
                                    Cadastre uma categoria antes (menu Produtos).
                                </p>
                            ) : (
                                <select
                                    id="custom-category"
                                    value={form.categoryId ?? ""}
                                    onChange={(e) => change({ categoryId: Number(e.target.value) })}
                                    className="ui-input w-full"
                                >
                                    {categories.map((category) => (
                                        <option key={category.id} value={category.id}>
                                            {category.name}
                                        </option>
                                    ))}
                                </select>
                            )}
                        </div>
                    )}
                </div>

                {error && <p className="text-sm text-red-600">{error}</p>}

                <div className="flex justify-end gap-2">
                    <button type="button" onClick={onClose} className="btn btn-secondary">
                        Cancelar
                    </button>
                    <button type="button" onClick={handleAdd} className="btn btn-primary">
                        Adicionar à venda
                    </button>
                </div>
            </div>
        </Modal>
    )
}
