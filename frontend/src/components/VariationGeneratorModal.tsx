import { useEffect, useState, type FormEvent } from "react"

import {
    countCombinations,
    generateGroups,
    previewGroups,
    type GenerationGroups,
    type GenerationSelection,
} from "../api/variations"
import {
    addVariationOption,
    createVariationType,
} from "../api/variationTypes"

import type { GenerationPreview, Product, VariationType } from "../types"
import { variationErrorMessage } from "../utils/variationErrors"
import {
    HARD_LIMIT,
    SOFT_LIMIT,
    describeGroups,
    isColorType,
    looksLikeColor,
    typesInUse,
} from "../utils/variations"

import { Icon } from "./Icon"
import { Modal } from "./Modal"
import { OptionDot } from "./OptionDot"
import { Spinner } from "./Spinner"

interface VariationGeneratorModalProps {
    // null while the product is being registered: nothing is saved here, the choice is
    // handed to the form (onSelect) and the variations are created together with the product
    product: Product | null
    // the types of the store (the screen reloads them when one is created here)
    types: VariationType[]
    // registering a product: what was chosen before, to reopen the choice where it stopped
    initialGroups?: GenerationGroups
    onClose: () => void
    onTypesChanged: () => Promise<void>
    // an existing product: the variations were created
    onDone?: (message: string) => Promise<void>
    // a new product: the choice
    onSelect?: (groups: GenerationGroups) => void
}

// the steps: types -> options of each type -> (two or more types) which options of the second
// type each option of the first one has -> summary
type StepKind = "types" | "options" | "combos" | "summary"

const chipClass = (selected: boolean) =>
    `inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition ${
        selected
            ? "border-brand-700 bg-brand-700 text-white"
            : "border-slate-300 bg-surface text-slate-700 hover:border-slate-400"
    }`

// which options of the second type each option of the first type does NOT have, read from what
// already exists (existing product) or from the choice made before (new product)
function initialExcluded(
    product: Product | null,
    start: { id: number; optionIds: number[] }[],
    groups: GenerationGroups | undefined,
): Record<number, number[]> {
    if (start.length < 2) return {}

    const ordered = [...start].sort((a, b) => a.id - b.id)
    const [rowType, columnType] = ordered

    // row option id -> the column options it has
    const has = new Map<number, Set<number>>()

    if (product) {
        for (const variation of product.variations) {
            const row = variation.options.find((option) => option.type_id === rowType.id)
            const column = variation.options.find((option) => option.type_id === columnType.id)

            if (!row || !column) continue

            has.set(row.id, (has.get(row.id) ?? new Set()).add(column.id))
        }
    } else if ((groups?.length ?? 0) > 1) {
        for (const group of groups ?? []) {
            const row = group[0].option_ids[0]
            has.set(row, new Set(group[1].option_ids))
        }
    }

    const result: Record<number, number[]> = {}

    for (const [row, columns] of has) {
        result[row] = columnType.optionIds.filter((id) => !columns.has(id))
    }

    return result
}

export function VariationGeneratorModal({
    product,
    types,
    initialGroups,
    onClose,
    onTypesChanged,
    onDone,
    onSelect,
}: VariationGeneratorModalProps) {
    const draft = product === null

    // what is already there: the variations of the product, or the earlier choice of the form
    const [start] = useState<{ id: number; optionIds: number[] }[]>(() => {
        if (product) {
            return typesInUse(product.variations, types).map((type) => ({
                id: type.id,
                optionIds: type.options.map((option) => option.id),
            }))
        }

        // an earlier choice of the form: every group has the same types, the options are merged
        const groups = initialGroups ?? []

        return (groups[0] ?? []).map((item, index) => ({
            id: item.type_id,
            optionIds: [...new Set(groups.flatMap((group) => group[index].option_ids))],
        }))
    })
    // a product that already has typed variations is being extended, not started
    const editMode = !draft && start.length > 0

    const [step, setStep] = useState<number>(start.length > 0 ? 2 : 1)
    const [selectedTypes, setSelectedTypes] = useState<number[]>(() => start.map((item) => item.id))
    // type id -> ids of the options chosen for this product
    const [selected, setSelected] = useState<Record<number, number[]>>(() =>
        Object.fromEntries(start.map((item) => [item.id, item.optionIds])),
    )
    const [activeTypeId, setActiveTypeId] = useState<number | null>(start[0]?.id ?? null)
    // option of the first type -> options of the second type it does NOT have (all start marked)
    const [excluded, setExcluded] = useState<Record<number, number[]>>(() =>
        initialExcluded(product, start, initialGroups),
    )

    const [showNewType, setShowNewType] = useState(false)
    const [newTypeName, setNewTypeName] = useState("")
    const [newTypeOptions, setNewTypeOptions] = useState("")
    const [newOptionName, setNewOptionName] = useState("")

    const [preview, setPreview] = useState<GenerationPreview | null>(null)
    const [previewing, setPreviewing] = useState(false)
    const [creating, setCreating] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string | null>(null)

    // the chosen types, in the order the names use (the type created first comes first)
    const chosenTypes = types
        .filter((type) => selectedTypes.includes(type.id))
        .sort((a, b) => a.id - b.id)

    function chosenOptionIds(type: VariationType): number[] {
        return type.options
            .filter((option) => selected[type.id]?.includes(option.id))
            .map((option) => option.id)
    }

    const selection: GenerationSelection[] = chosenTypes.map((type) => ({
        type_id: type.id,
        option_ids: chosenOptionIds(type),
    }))

    // with two or more types the user can say which options of the second type each option of
    // the first one has (size P in Preta and Branca, size M only in Preta)
    const multi = chosenTypes.length >= 2
    const kinds: StepKind[] = multi
        ? ["types", "options", "combos", "summary"]
        : ["types", "options", "summary"]
    const kind = kinds[step - 1] ?? "summary"

    const rowType = multi ? chosenTypes[0] : null
    const columnType = multi ? chosenTypes[1] : null
    const rowIds = rowType ? chosenOptionIds(rowType) : []
    const columnIds = columnType ? chosenOptionIds(columnType) : []

    function columnsOf(rowOptionId: number): number[] {
        const out = excluded[rowOptionId] ?? []
        return columnIds.filter((id) => !out.includes(id))
    }

    const uniform = !multi || rowIds.every((id) => columnsOf(id).length === columnIds.length)

    // what is sent to the API: one request when everything combines with everything, otherwise
    // one request per option of the first type
    const groups: GenerationGroups = uniform
        ? selection.length === 0
            ? []
            : [selection]
        : rowIds
              .filter((id) => columnsOf(id).length > 0)
              .map((id) =>
                  chosenTypes.map((type, index) => ({
                      type_id: type.id,
                      option_ids:
                          index === 0
                              ? [id]
                              : index === 1
                                ? columnsOf(id)
                                : chosenOptionIds(type),
                  })),
              )

    const baseCombos =
        selection.length === 0
            ? 0
            : selection.reduce((total, item) => total * item.option_ids.length, 1)
    const combos = countCombinations(groups)

    const overLimit = combos > HARD_LIMIT
    const groupsKey = JSON.stringify(groups)

    const activeType = chosenTypes.find((type) => type.id === activeTypeId) ?? chosenTypes[0] ?? null

    // the summary asks the API what would happen, so "already exist" is never a guess
    useEffect(() => {
        // a product that does not exist yet has nothing to compare with
        if (product === null || kind !== "summary" || combos === 0 || overLimit) {
            setPreview(null)
            return
        }

        let cancelled = false
        setPreviewing(true)

        previewGroups(product.id, JSON.parse(groupsKey) as GenerationGroups)
            .then((result) => {
                if (cancelled) return
                setPreview(result)
                setError(null)
            })
            .catch((e) => {
                if (cancelled) return
                setError(variationErrorMessage(e, "Não foi possível calcular as variantes."))
            })
            .finally(() => {
                if (!cancelled) setPreviewing(false)
            })

        return () => {
            cancelled = true
        }
    }, [kind, groupsKey, combos, overLimit, product])

    function toggleType(typeId: number) {
        setSelectedTypes((current) =>
            current.includes(typeId) ? current.filter((id) => id !== typeId) : [...current, typeId],
        )

        // a type picked for the first time starts with nothing marked: each product has only
        // some of the options, and the user marks the ones in stock on the next step
        if (!selected[typeId]) {
            setSelected((current) => ({ ...current, [typeId]: [] }))
        }
    }

    function toggleOption(typeId: number, optionId: number) {
        setSelected((current) => {
            const list = current[typeId] ?? []

            return {
                ...current,
                [typeId]: list.includes(optionId)
                    ? list.filter((id) => id !== optionId)
                    : [...list, optionId],
            }
        })
    }

    function setAll(type: VariationType, marked: boolean) {
        setSelected((current) => ({
            ...current,
            [type.id]: marked ? type.options.map((option) => option.id) : [],
        }))
    }

    async function handleCreateType(event: FormEvent) {
        event.preventDefault()
        setError(null)

        const name = newTypeName.trim()

        if (!name) {
            setError("Dê um nome ao tipo.")
            return
        }

        const options = newTypeOptions
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean)

        setBusy(true)

        try {
            const created = await createVariationType(name, options)
            await onTypesChanged()

            setSelectedTypes((current) => [...current, created.id])
            setSelected((current) => ({
                ...current,
                [created.id]: created.options.map((option) => option.id),
            }))
            setActiveTypeId(created.id)
            setShowNewType(false)
            setNewTypeName("")
            setNewTypeOptions("")
        } catch (e) {
            setError(variationErrorMessage(e, "Não foi possível criar o tipo."))
        } finally {
            setBusy(false)
        }
    }

    async function handleAddOption(event: FormEvent) {
        event.preventDefault()

        const name = newOptionName.trim()

        if (!activeType || !name) return

        setError(null)
        setBusy(true)

        try {
            const created = await addVariationOption(activeType.id, name)
            await onTypesChanged()

            // the option the user just typed is meant for this product
            setSelected((current) => ({
                ...current,
                [activeType.id]: [...(current[activeType.id] ?? []), created.id],
            }))
            setNewOptionName("")
        } catch (e) {
            setError(variationErrorMessage(e, "Não foi possível adicionar a opção."))
        } finally {
            setBusy(false)
        }
    }

    function toggleColumn(rowOptionId: number, optionId: number) {
        setExcluded((current) => {
            const out = current[rowOptionId] ?? []

            return {
                ...current,
                [rowOptionId]: out.includes(optionId)
                    ? out.filter((id) => id !== optionId)
                    : [...out, optionId],
            }
        })
    }

    function setAllColumns(rowOptionId: number, marked: boolean) {
        setExcluded((current) => ({ ...current, [rowOptionId]: marked ? [] : [...columnIds] }))
    }

    function goTo(next: number) {
        setError(null)

        if (next === 2 && !chosenTypes.some((type) => type.id === activeTypeId)) {
            setActiveTypeId(chosenTypes[0]?.id ?? null)
        }

        setStep(next)
    }

    async function handleCreate() {
        // registering a product: the form keeps the choice and creates everything on save
        if (product === null) {
            onSelect?.(groups)
            return
        }

        setError(null)
        setCreating(true)

        try {
            const result = await generateGroups(product.id, groups)

            const parts = [
                `${result.created} ${result.created === 1 ? "variante criada" : "variantes criadas"}.`,
            ]

            if (result.skipped > 0) parts.push(`${result.skipped} já existiam e não mudaram.`)
            if (result.removed_default) parts.push('A variação "Padrão", vazia, foi removida.')

            await onDone?.(parts.join(" "))
        } catch (e) {
            setCreating(false)
            setError(variationErrorMessage(e, "Não foi possível criar as variantes."))
        }
    }

    const toCreate = preview?.to_create ?? combos
    const existing = preview?.existing ?? 0
    const nothingNew = preview !== null && preview.to_create === 0

    let title = editMode ? "Adicionar tipo ou opção" : "Adicionar variações"

    const activeIndex = activeType ? chosenTypes.findIndex((type) => type.id === activeType.id) : -1
    const nextType = activeIndex >= 0 ? chosenTypes[activeIndex + 1] : undefined

    // mistakes like "Preto" inside "Tamanho" are warned about, never blocked
    const typedOptionNames = newTypeOptions
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    const newTypeLooksWrong = !isColorType(newTypeName) && typedOptionNames.some(looksLikeColor)
    const newOptionLooksWrong =
        activeType !== null && !isColorType(activeType.name) && looksLikeColor(newOptionName)

    if (kind === "types") title = "O que muda neste produto?"
    if (kind === "options") {
        title = activeType ? `Quais opções de ${activeType.name}?` : "Quais opções?"
    }
    if (kind === "combos" && rowType && columnType) {
        title = `Quais ${columnType.name} em cada ${rowType.name}?`
    }
    if (kind === "summary") {
        title = draft
            ? `Este produto terá ${combos} ${combos === 1 ? "variante" : "variantes"}`
            : nothingNew
              ? "Nada novo para criar"
              : editMode || existing > 0
                ? `Criar ${toCreate} ${toCreate === 1 ? "nova variante" : "novas variantes"}?`
                : `Vamos criar ${combos} variantes?`
    }

    if (creating) {
        return (
            <Modal open title="Criando variantes" onClose={() => undefined} widthClass="max-w-md">
                <div className="flex flex-col items-center gap-4 py-8 text-center">
                    <Spinner />
                    <p className="text-base font-semibold text-slate-900">
                        Criando {toCreate} {toCreate === 1 ? "variante" : "variantes"}…
                    </p>
                    <p className="text-sm text-slate-500">Leva só um instante.</p>
                </div>
            </Modal>
        )
    }

    return (
        <Modal open title={title} onClose={onClose} widthClass="max-w-xl">
            <div className="mb-4">
                <p className="mb-1.5 text-xs font-medium text-slate-500">
                    Passo {step} de {kinds.length}
                </p>
                <div className="flex gap-1.5" aria-hidden="true">
                    {kinds.map((_, index) => index + 1).map((item) => (
                        <span
                            key={item}
                            className={`h-1 flex-1 rounded-full ${item <= step ? "bg-brand-700" : "bg-slate-200"}`}
                        />
                    ))}
                </div>
            </div>

            <div className="space-y-4">
                {kind === "types" && (
                    <>
                        <div className="rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm text-slate-800">
                            <p>
                                <strong>Tipo</strong> é o que muda de um item para outro do mesmo
                                produto, como Tamanho ou Cor. Marque abaixo os tipos que este
                                produto tem.
                            </p>
                            <p className="mt-1.5 text-slate-600">
                                No próximo passo você escolhe, para cada tipo, só as{" "}
                                <strong>opções</strong> que tem em estoque (por exemplo, P e M em
                                Tamanho; Preto e Branco em Cor).
                            </p>
                        </div>

                        <ul className="space-y-2">
                            {types.map((type) => {
                                const on = selectedTypes.includes(type.id)

                                return (
                                    <li key={type.id}>
                                        <button
                                            type="button"
                                            aria-pressed={on}
                                            onClick={() => toggleType(type.id)}
                                            className={`flex min-h-16 w-full items-center gap-3 rounded-xl border p-3 text-left transition ${
                                                on
                                                    ? "border-brand-600 bg-brand-50"
                                                    : "border-slate-200 bg-surface hover:border-slate-300"
                                            }`}
                                        >
                                            <span
                                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 ${
                                                    on
                                                        ? "border-brand-700 bg-brand-700 text-white"
                                                        : "border-slate-400"
                                                }`}
                                            >
                                                {on && <Icon name="check" className="h-3.5 w-3.5" />}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block text-sm font-semibold text-slate-900">
                                                    {type.name}
                                                </span>
                                                <span className="block truncate text-xs text-slate-500">
                                                    {type.options
                                                        .slice(0, 5)
                                                        .map((option) => option.name)
                                                        .join(", ")}
                                                    {type.options.length > 5 ? "…" : ""}
                                                    {type.options.length === 0 ? "Sem opções" : ""}
                                                </span>
                                            </span>
                                            <span className="shrink-0 text-xs text-slate-500">
                                                {type.options.length}{" "}
                                                {type.options.length === 1 ? "opção" : "opções"}
                                            </span>
                                        </button>
                                    </li>
                                )
                            })}
                        </ul>

                        {showNewType || types.length === 0 ? (
                            <form
                                onSubmit={handleCreateType}
                                className="card space-y-3 p-4"
                            >
                                <p className="text-sm font-semibold text-slate-900">
                                    Criar um tipo novo
                                </p>
                                <div>
                                    <label htmlFor="new-type-name" className="ui-label">
                                        1. O que muda no produto?
                                    </label>
                                    <input
                                        id="new-type-name"
                                        value={newTypeName}
                                        onChange={(event) => setNewTypeName(event.target.value)}
                                        maxLength={50}
                                        placeholder="Ex.: Cor"
                                        className="ui-input w-full"
                                    />
                                    <p className="mt-1 text-xs text-slate-500">
                                        Só o nome: Tamanho, Cor, Sabor, Estampa…
                                    </p>
                                </div>
                                <div>
                                    <label htmlFor="new-type-options" className="ui-label">
                                        2. Quais são as opções desse tipo?
                                    </label>
                                    <input
                                        id="new-type-options"
                                        value={newTypeOptions}
                                        onChange={(event) => setNewTypeOptions(event.target.value)}
                                        placeholder="Ex.: Preto, Branco, Amarelo"
                                        className="ui-input w-full"
                                    />
                                    <p className="mt-1 text-xs text-slate-500">
                                        Separe por vírgula. Pode ser a lista completa da loja: em
                                        cada produto você marca só as que tem. Dá para adicionar mais
                                        depois.
                                    </p>
                                    {newTypeLooksWrong && (
                                        <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                                            Parece que há cores nas opções de “{newTypeName.trim() || "este tipo"}”.
                                            Cor é um tipo à parte: crie um tipo chamado “Cor” para
                                            elas, assim Tamanho e Cor não se misturam.
                                        </p>
                                    )}
                                </div>
                                <div className="flex justify-end gap-3">
                                    {types.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setShowNewType(false)}
                                            className="btn btn-ghost"
                                        >
                                            Cancelar
                                        </button>
                                    )}
                                    <button type="submit" disabled={busy} className="btn btn-primary">
                                        Criar tipo
                                    </button>
                                </div>
                            </form>
                        ) : (
                            <button
                                type="button"
                                onClick={() => setShowNewType(true)}
                                className="btn btn-secondary"
                            >
                                <Icon name="plus" className="h-4 w-4" />
                                Criar novo tipo
                            </button>
                        )}
                    </>
                )}

                {kind === "options" && activeType && (
                    <>
                        {chosenTypes.length > 1 && (
                            <div
                                role="tablist"
                                aria-label="Tipos"
                                className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1"
                            >
                                {chosenTypes.map((type) => (
                                    <button
                                        key={type.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={type.id === activeType.id}
                                        onClick={() => setActiveTypeId(type.id)}
                                        className={`min-h-9 rounded-lg px-3 text-sm transition ${
                                            type.id === activeType.id
                                                ? "bg-surface font-semibold text-slate-900 shadow-xs"
                                                : "font-medium text-slate-600"
                                        }`}
                                    >
                                        {type.name}{" "}
                                        <span className="text-slate-400">
                                            {chosenOptionIds(type).length}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}

                        <p className="text-sm text-slate-600">
                            Toque nas opções de <strong>{activeType.name}</strong> que este produto
                            tem. As que ficarem em branco <strong>não</strong> serão criadas.
                            {chosenTypes.length > 1 && (
                                <>
                                    {" "}
                                    (Tipo {activeIndex + 1} de {chosenTypes.length}.)
                                </>
                            )}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold text-slate-900">
                                {activeType.name}
                            </h3>
                            <span className="text-sm text-slate-500">
                                {chosenOptionIds(activeType).length} de {activeType.options.length}{" "}
                                marcadas
                            </span>
                        </div>

                        <div className="flex gap-4 text-sm font-medium">
                            <button
                                type="button"
                                onClick={() => setAll(activeType, true)}
                                className="text-brand-700 hover:text-brand-800"
                            >
                                Marcar todas
                            </button>
                            <button
                                type="button"
                                onClick={() => setAll(activeType, false)}
                                className="text-slate-600 hover:text-slate-900"
                            >
                                Desmarcar todas
                            </button>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {activeType.options.map((option) => {
                                const on = selected[activeType.id]?.includes(option.id) ?? false

                                return (
                                    <button
                                        key={option.id}
                                        type="button"
                                        aria-pressed={on}
                                        onClick={() => toggleOption(activeType.id, option.id)}
                                        className={chipClass(on)}
                                    >
                                        <OptionDot
                                            typeName={activeType.name}
                                            optionName={option.name}
                                        />
                                        {on ? (
                                            <Icon name="check" className="h-3.5 w-3.5" />
                                        ) : (
                                            <span
                                                aria-hidden="true"
                                                className="h-3.5 w-3.5 rounded-full border border-slate-400"
                                            />
                                        )}
                                        {option.name}
                                    </button>
                                )
                            })}
                        </div>

                        {activeType.options.length === 0 && (
                            <p className="text-sm text-slate-500">
                                Este tipo ainda não tem opções. Adicione a primeira abaixo.
                            </p>
                        )}

                        <div>
                            <p className="mb-1.5 text-xs font-medium text-slate-500">
                                Falta alguma opção de {activeType.name} na lista?
                            </p>
                            <form onSubmit={handleAddOption} className="flex gap-2">
                                <input
                                    value={newOptionName}
                                    onChange={(event) => setNewOptionName(event.target.value)}
                                    maxLength={50}
                                    placeholder={`Nova opção de ${activeType.name}`}
                                    aria-label="Nova opção"
                                    className="ui-input min-w-0 flex-1"
                                />
                                <button
                                    type="submit"
                                    disabled={busy}
                                    aria-label="Adicionar opção"
                                    className="btn btn-secondary"
                                >
                                    <Icon name="plus" className="h-4 w-4" />
                                </button>
                            </form>
                            {newOptionLooksWrong && (
                                <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                                    “{newOptionName.trim()}” parece uma cor. Se for, ela deve ficar no
                                    tipo “Cor”, não em {activeType.name}.
                                </p>
                            )}
                        </div>

                        {chosenOptionIds(activeType).length === 0 && (
                            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                                Marque pelo menos uma opção de {activeType.name}.
                            </p>
                        )}
                    </>
                )}

                {kind === "combos" && rowType && columnType && (
                    <>
                        <p className="text-sm text-slate-600">
                            Cada <strong>{rowType.name}</strong> começa com todas as{" "}
                            <strong>{columnType.name}</strong> que você marcou. Desmarque as que
                            esse {rowType.name} <strong>não</strong> tem. Se todos têm as mesmas,
                            é só continuar.
                        </p>

                        {chosenTypes.length > 2 && (
                            <p className="text-xs text-slate-500">
                                {chosenTypes
                                    .slice(2)
                                    .map((type) => type.name)
                                    .join(", ")}{" "}
                                vale para todos.
                            </p>
                        )}

                        <ul className="space-y-3">
                            {rowType.options
                                .filter((option) => rowIds.includes(option.id))
                                .map((row) => {
                                    const marked = columnsOf(row.id)

                                    return (
                                        <li
                                            key={row.id}
                                            className="rounded-xl border border-slate-200 bg-surface p-3"
                                        >
                                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                                <h3 className="text-sm font-semibold text-slate-900">
                                                    {rowType.name} {row.name}
                                                </h3>
                                                <span className="text-xs text-slate-500">
                                                    {marked.length} de {columnIds.length}
                                                </span>
                                            </div>

                                            <div className="flex flex-wrap gap-2">
                                                {columnType.options
                                                    .filter((option) => columnIds.includes(option.id))
                                                    .map((option) => {
                                                        const on = marked.includes(option.id)

                                                        return (
                                                            <button
                                                                key={option.id}
                                                                type="button"
                                                                aria-pressed={on}
                                                                onClick={() =>
                                                                    toggleColumn(row.id, option.id)
                                                                }
                                                                className={chipClass(on)}
                                                            >
                                                                <OptionDot
                                                                    typeName={columnType.name}
                                                                    optionName={option.name}
                                                                />
                                                                {on ? (
                                                                    <Icon
                                                                        name="check"
                                                                        className="h-3.5 w-3.5"
                                                                    />
                                                                ) : (
                                                                    <span
                                                                        aria-hidden="true"
                                                                        className="h-3.5 w-3.5 rounded-full border border-slate-400"
                                                                    />
                                                                )}
                                                                {option.name}
                                                            </button>
                                                        )
                                                    })}
                                            </div>

                                            <div className="mt-2 flex gap-4 text-xs font-medium">
                                                <button
                                                    type="button"
                                                    onClick={() => setAllColumns(row.id, true)}
                                                    className="text-brand-700 hover:text-brand-800"
                                                >
                                                    Todas
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setAllColumns(row.id, false)}
                                                    className="text-slate-600 hover:text-slate-900"
                                                >
                                                    Nenhuma
                                                </button>
                                            </div>

                                            {marked.length === 0 && (
                                                <p className="mt-2 text-xs text-amber-800">
                                                    Sem nenhuma {columnType.name}, este {rowType.name}{" "}
                                                    não será criado.
                                                </p>
                                            )}
                                        </li>
                                    )
                                })}
                        </ul>
                    </>
                )}

                {kind === "summary" && (
                    <>
                        <div>
                            <p className="text-5xl font-bold tracking-tight text-slate-900 tabular-nums">
                                {previewing ? "…" : toCreate}
                            </p>
                            <p className="mt-1 text-sm text-slate-500">
                                {describeGroups(groups, chosenTypes)} = {combos} {combos === 1 ? "combinação" : "combinações"}
                            </p>
                        </div>

                        {draft && combos > 0 && !overLimit && (
                            <p className="flex gap-2.5 rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm text-slate-800">
                                <Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                                <span>
                                    As variantes são criadas junto com o produto. O estoque de cada
                                    uma você lança depois, numa grade.
                                </span>
                            </p>
                        )}

                        {existing > 0 && !nothingNew && (
                            <p className="flex gap-2.5 rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm text-slate-800">
                                <Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                                <span>
                                    <strong>
                                        {toCreate} {toCreate === 1 ? "nova variante será criada" : "novas variantes serão criadas"}, {existing} já {existing === 1 ? "existe" : "existem"}
                                    </strong>{" "}
                                    e não {existing === 1 ? "muda" : "mudam"}: estoque, lotes e códigos continuam
                                    iguais.
                                </span>
                            </p>
                        )}

                        {nothingNew && (
                            <p className="flex gap-2.5 rounded-xl border border-brand-100 bg-brand-50 p-3 text-sm text-slate-800">
                                <Icon name="check" className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                                <span>
                                    Todas as {combos} combinações já existem neste produto. Escolha
                                    outras opções para criar novas.
                                </span>
                            </p>
                        )}

                        {preview?.removes_default && (
                            <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                                A variação <strong>Padrão</strong>, que está vazia, será removida para
                                dar lugar às novas.
                            </p>
                        )}

                        {combos > SOFT_LIMIT && !overLimit && (
                            <p className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                                <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
                                <span>
                                    <strong>{combos} variantes é bastante.</strong> Confira se todas
                                    as opções vendem mesmo. Dá para criar assim mesmo.
                                </span>
                            </p>
                        )}

                        {overLimit && (
                            <p
                                role="alert"
                                className="flex gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
                            >
                                <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
                                <span>
                                    <strong>
                                        {combos} combinações passam do limite de {HARD_LIMIT}.
                                    </strong>{" "}
                                    Tire opções ou separe em produtos diferentes (por exemplo, um
                                    produto por estampa).
                                </span>
                            </p>
                        )}

                        {combos === 0 && (
                            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                                Escolha pelo menos uma opção em cada tipo.
                            </p>
                        )}

                        {chosenTypes.map((type) => (
                            <div key={type.id}>
                                <div className="mb-1.5 flex items-center justify-between gap-3">
                                    <h3 className="text-sm font-semibold text-slate-900">
                                        {type.name}
                                    </h3>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setActiveTypeId(type.id)
                                            goTo(2)
                                        }}
                                        className="text-sm font-medium text-brand-700 hover:text-brand-800"
                                    >
                                        Editar
                                    </button>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {type.options
                                        .filter((option) => selected[type.id]?.includes(option.id))
                                        .map((option) => (
                                            <span
                                                key={option.id}
                                                className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-brand-100 bg-brand-50 pl-3 text-sm font-medium text-brand-800"
                                            >
                                                <OptionDot
                                                    typeName={type.name}
                                                    optionName={option.name}
                                                />
                                                {option.name}
                                                <button
                                                    type="button"
                                                    onClick={() => toggleOption(type.id, option.id)}
                                                    aria-label={`Remover ${option.name}`}
                                                    className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-brand-100"
                                                >
                                                    <Icon name="close" className="h-3.5 w-3.5" />
                                                </button>
                                            </span>
                                        ))}
                                </div>
                            </div>
                        ))}

                        {multi && (
                            <button
                                type="button"
                                onClick={() => goTo(3)}
                                className="text-sm font-medium text-brand-700 hover:text-brand-800"
                            >
                                Editar {columnType?.name} de cada {rowType?.name}
                            </button>
                        )}

                        {preview && preview.variations.length > 0 && (
                            <p className="text-sm text-slate-500">
                                Exemplos:{" "}
                                {preview.variations
                                    .filter((item) => !item.exists)
                                    .slice(0, 3)
                                    .map((item) => item.name)
                                    .join(" · ")}
                                …
                            </p>
                        )}
                    </>
                )}

                {error && (
                    <p role="alert" className="text-sm text-red-600">
                        {error}
                    </p>
                )}

                <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    {kind === "types" ? (
                        <span className="text-sm text-slate-500">
                            {selectedTypes.length} {selectedTypes.length === 1 ? "tipo" : "tipos"}
                        </span>
                    ) : (
                        <button
                            type="button"
                            onClick={() => {
                                // inside the options step, back means the previous type first
                                if (kind === "options" && activeIndex > 0) {
                                    setActiveTypeId(chosenTypes[activeIndex - 1].id)
                                    return
                                }

                                goTo(step - 1)
                            }}
                            className="btn btn-ghost"
                        >
                            Voltar
                        </button>
                    )}

                    {kind === "types" && (
                        <button
                            type="button"
                            disabled={chosenTypes.length === 0}
                            onClick={() => goTo(2)}
                            className="btn btn-primary"
                        >
                            Continuar
                        </button>
                    )}

                    {kind === "options" && nextType && activeType && (
                        <button
                            type="button"
                            disabled={chosenOptionIds(activeType).length === 0}
                            onClick={() => {
                                setError(null)
                                setActiveTypeId(nextType.id)
                            }}
                            className="btn btn-primary"
                        >
                            Próximo: {nextType.name}
                        </button>
                    )}

                    {kind === "options" && !nextType && (
                        <button
                            type="button"
                            disabled={baseCombos === 0}
                            onClick={() => goTo(3)}
                            className="btn btn-primary"
                        >
                            {multi ? "Continuar" : `Ver resumo · ${combos}`}
                        </button>
                    )}

                    {kind === "combos" && (
                        <button
                            type="button"
                            disabled={combos === 0}
                            onClick={() => goTo(4)}
                            className="btn btn-primary"
                        >
                            Ver resumo · {combos}
                        </button>
                    )}

                    {kind === "summary" && (
                        <button
                            type="button"
                            disabled={
                                combos === 0 ||
                                overLimit ||
                                (!draft && (previewing || nothingNew || preview === null))
                            }
                            onClick={handleCreate}
                            className="btn btn-primary"
                        >
                            {draft
                                ? `Usar ${combos} ${combos === 1 ? "variante" : "variantes"}`
                                : `Criar ${toCreate} ${toCreate === 1 ? "variante" : "variantes"}`}
                        </button>
                    )}
                </div>
            </div>
        </Modal>
    )
}
