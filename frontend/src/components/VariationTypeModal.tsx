import { useState, type FormEvent, type KeyboardEvent } from "react"

import {
    addVariationOption,
    createVariationType,
    deleteVariationOption,
    deleteVariationType,
    renameVariationOption,
    reorderVariationOptions,
    updateVariationType,
} from "../api/variationTypes"

import type { VariationType } from "../types"
import { variationErrorMessage } from "../utils/variationErrors"

import { ConfirmDialog } from "./ConfirmDialog"
import { Icon } from "./Icon"
import { Modal } from "./Modal"
import { OptionDot } from "./OptionDot"

interface VariationTypeModalProps {
    // null = a new type
    variationType: VariationType | null
    onClose: () => void
    // after any change: the page reloads the list and shows the message
    onChanged: (message?: string) => Promise<void>
}

interface OptionRowProps {
    typeName: string
    value: string
    // how many variations use it (existing options only)
    usage?: number
    readOnly?: boolean
    first: boolean
    last: boolean
    disabled: boolean
    onChange?: (value: string) => void
    onCommit?: () => void
    onUp: () => void
    onDown: () => void
    onRemove: () => void
}

function OptionRow({
    typeName,
    value,
    usage = 0,
    readOnly = false,
    first,
    last,
    disabled,
    onChange,
    onCommit,
    onUp,
    onDown,
    onRemove,
}: OptionRowProps) {
    function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key === "Enter") {
            event.preventDefault()
            event.currentTarget.blur()
        }
    }

    return (
        <li className="flex min-h-14 items-center gap-1 py-1.5">
            <div className="flex flex-col">
                <button
                    type="button"
                    onClick={onUp}
                    disabled={first || disabled}
                    aria-label={`Subir ${value}`}
                    className="flex h-6 w-9 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 disabled:hover:bg-transparent"
                >
                    <Icon name="arrowUp" className="h-4 w-4" />
                </button>
                <button
                    type="button"
                    onClick={onDown}
                    disabled={last || disabled}
                    aria-label={`Descer ${value}`}
                    className="flex h-6 w-9 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 disabled:hover:bg-transparent"
                >
                    <Icon name="arrowDown" className="h-4 w-4" />
                </button>
            </div>

            <OptionDot typeName={typeName} optionName={value} />

            {readOnly ? (
                <span className="min-w-0 flex-1 truncate px-2 text-sm text-slate-900">{value}</span>
            ) : (
                <input
                    value={value}
                    onChange={(event) => onChange?.(event.target.value)}
                    onBlur={onCommit}
                    onKeyDown={handleKeyDown}
                    maxLength={50}
                    aria-label={`Nome da opção ${value}`}
                    className="ui-input min-w-0 flex-1 border-transparent shadow-none hover:border-slate-300"
                />
            )}

            {usage > 0 && (
                <span className="badge shrink-0 bg-slate-100 text-slate-600">
                    em {usage} {usage === 1 ? "variação" : "variações"}
                </span>
            )}

            <button
                type="button"
                onClick={onRemove}
                disabled={disabled}
                aria-label={`Remover ${value}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
            >
                <Icon name="close" className="h-5 w-5" />
            </button>
        </li>
    )
}

function moved<T>(list: T[], index: number, direction: -1 | 1): T[] {
    const next = [...list]
    const target = index + direction

    if (target < 0 || target >= next.length) return next;

    [next[index], next[target]] = [next[target], next[index]]

    return next
}

export function VariationTypeModal({ variationType, onClose, onChanged }: VariationTypeModalProps) {
    const isNew = variationType === null

    const [name, setName] = useState(variationType?.name ?? "")
    const [draftOptions, setDraftOptions] = useState<string[]>([])
    const [newOption, setNewOption] = useState("")
    // option id -> what the user is typing, until it is saved
    const [edits, setEdits] = useState<Record<number, string>>({})
    const [error, setError] = useState<string | null>(null)
    const [busy, setBusy] = useState(false)
    const [confirmingDelete, setConfirmingDelete] = useState(false)

    const options = variationType?.options ?? []
    const usage = variationType?.usage_count ?? 0

    async function run(action: () => Promise<void>, message: string | undefined, fallback: string) {
        setError(null)
        setBusy(true)

        try {
            await action()
            await onChanged(message)
        } catch (e) {
            setError(variationErrorMessage(e, fallback))
        } finally {
            setBusy(false)
        }
    }

    // ---- a new type: everything is kept here until "Criar tipo" ----
    function addDraft(event: FormEvent) {
        event.preventDefault()
        setError(null)

        const value = newOption.trim()

        if (!value) return

        if (draftOptions.some((item) => item.toLowerCase() === value.toLowerCase())) {
            setError("Essa opção já está na lista.")
            return
        }

        setDraftOptions([...draftOptions, value])
        setNewOption("")
    }

    async function handleCreate() {
        const value = name.trim()

        if (!value) {
            setError("Dê um nome ao tipo.")
            return
        }

        setError(null)
        setBusy(true)

        try {
            await createVariationType(value, draftOptions)
            await onChanged(`Tipo "${value}" criado.`)
            onClose()
        } catch (e) {
            setError(variationErrorMessage(e, "Não foi possível criar o tipo."))
        } finally {
            setBusy(false)
        }
    }

    // ---- an existing type: every change is saved right away ----
    async function handleSaveName(event: FormEvent) {
        event.preventDefault()

        const value = name.trim()

        if (!variationType || !value || value === variationType.name) return

        await run(
            () => updateVariationType(variationType.id, value).then(() => undefined),
            `Tipo renomeado para "${value}".`,
            "Não foi possível renomear o tipo.",
        )
    }

    async function handleAddOption(event: FormEvent) {
        event.preventDefault()

        const value = newOption.trim()

        if (!variationType || !value) return

        await run(
            () => addVariationOption(variationType.id, value).then(() => undefined),
            `Opção "${value}" adicionada.`,
            "Não foi possível adicionar a opção.",
        )
        setNewOption("")
    }

    async function commitRename(optionId: number, current: string) {
        const typed = edits[optionId]

        if (typed === undefined) return

        const value = typed.trim()
        const clear = () =>
            setEdits((previous) => {
                const next = { ...previous }
                delete next[optionId]
                return next
            })

        if (value === current) {
            clear()
            return
        }

        if (!value) {
            clear()
            setError("O nome da opção não pode ficar vazio.")
            return
        }

        await run(
            () => renameVariationOption(optionId, value).then(() => undefined),
            `Opção renomeada para "${value}".`,
            "Não foi possível renomear a opção.",
        )
        clear()
    }

    async function handleMove(index: number, direction: -1 | 1) {
        if (!variationType) return

        const ids = moved(
            options.map((option) => option.id),
            index,
            direction,
        )

        await run(
            () => reorderVariationOptions(variationType.id, ids).then(() => undefined),
            undefined,
            "Não foi possível mudar a ordem.",
        )
    }

    async function handleRemoveOption(optionId: number, label: string, used: number) {
        if (used > 0) {
            setError(
                `"${label}" está em uso por ${used} ${used === 1 ? "variação" : "variações"} e não pode ser removida.`,
            )
            return
        }

        await run(
            () => deleteVariationOption(optionId),
            `Opção "${label}" removida.`,
            "Não foi possível remover a opção.",
        )
    }

    async function handleDeleteType() {
        if (!variationType) return

        setConfirmingDelete(false)

        setError(null)
        setBusy(true)

        try {
            await deleteVariationType(variationType.id)
            await onChanged(`Tipo "${variationType.name}" excluído.`)
            onClose()
        } catch (e) {
            setError(variationErrorMessage(e, "Não foi possível excluir o tipo."))
        } finally {
            setBusy(false)
        }
    }

    const typeName = name || variationType?.name || ""
    const hasChangedName = !isNew && name.trim() !== "" && name.trim() !== variationType?.name

    return (
        <Modal
            open
            title={isNew ? "Novo tipo de variação" : "Editar tipo"}
            onClose={onClose}
            widthClass="max-w-xl"
        >
            <div className="space-y-5">
                <form onSubmit={isNew ? (event) => event.preventDefault() : handleSaveName}>
                    <label htmlFor="type-name" className="ui-label">
                        Nome do tipo
                    </label>
                    <div className="flex gap-2">
                        <input
                            id="type-name"
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            maxLength={50}
                            placeholder="Ex.: Tamanho, Cor, Sabor"
                            className="ui-input min-w-0 flex-1"
                        />
                        {hasChangedName && (
                            <button type="submit" disabled={busy} className="btn btn-secondary">
                                Salvar nome
                            </button>
                        )}
                    </div>
                </form>

                <div>
                    <div className="mb-1 flex items-baseline justify-between gap-3">
                        <h3 className="text-sm font-semibold text-slate-900">Opções</h3>
                        <span className="text-xs text-slate-500">
                            Use as setas para mudar a ordem
                        </span>
                    </div>

                    {(isNew ? draftOptions.length : options.length) === 0 ? (
                        <p className="empty-state mt-2 p-6">
                            Nenhuma opção ainda. Adicione a primeira abaixo.
                        </p>
                    ) : (
                        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 px-2">
                            {isNew
                                ? draftOptions.map((option, index) => (
                                      <OptionRow
                                          key={option}
                                          typeName={typeName}
                                          value={option}
                                          readOnly
                                          first={index === 0}
                                          last={index === draftOptions.length - 1}
                                          disabled={busy}
                                          onUp={() => setDraftOptions(moved(draftOptions, index, -1))}
                                          onDown={() => setDraftOptions(moved(draftOptions, index, 1))}
                                          onRemove={() =>
                                              setDraftOptions(
                                                  draftOptions.filter((_, i) => i !== index),
                                              )
                                          }
                                      />
                                  ))
                                : options.map((option, index) => (
                                      <OptionRow
                                          key={option.id}
                                          typeName={typeName}
                                          value={edits[option.id] ?? option.name}
                                          usage={option.usage_count}
                                          first={index === 0}
                                          last={index === options.length - 1}
                                          disabled={busy}
                                          onChange={(value) =>
                                              setEdits((previous) => ({
                                                  ...previous,
                                                  [option.id]: value,
                                              }))
                                          }
                                          onCommit={() => commitRename(option.id, option.name)}
                                          onUp={() => handleMove(index, -1)}
                                          onDown={() => handleMove(index, 1)}
                                          onRemove={() =>
                                              handleRemoveOption(
                                                  option.id,
                                                  option.name,
                                                  option.usage_count,
                                              )
                                          }
                                      />
                                  ))}
                        </ul>
                    )}

                    <form
                        onSubmit={isNew ? addDraft : handleAddOption}
                        className="mt-3 flex gap-2"
                    >
                        <input
                            value={newOption}
                            onChange={(event) => setNewOption(event.target.value)}
                            maxLength={50}
                            placeholder="Nova opção (ex.: G, Preta, Chocolate)"
                            aria-label="Nova opção"
                            className="ui-input min-w-0 flex-1"
                        />
                        <button type="submit" disabled={busy} className="btn btn-secondary">
                            <Icon name="plus" className="h-4 w-4" />
                            Adicionar
                        </button>
                    </form>
                </div>

                {!isNew && usage > 0 && (
                    <div className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                        <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
                        <p>
                            Em uso por <strong>{usage}</strong>{" "}
                            {usage === 1 ? "variação" : "variações"}. Renomear uma opção muda o
                            nome em todas elas; remover uma opção em uso não é permitido.
                        </p>
                    </div>
                )}

                {error && (
                    <p role="alert" className="text-sm text-red-600">
                        {error}
                    </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    {isNew ? (
                        <span />
                    ) : (
                        <button
                            type="button"
                            onClick={() => setConfirmingDelete(true)}
                            disabled={busy}
                            className="btn btn-danger-outline"
                        >
                            <Icon name="trash" className="h-4 w-4" />
                            Excluir tipo
                        </button>
                    )}

                    <div className="flex gap-3">
                        <button type="button" onClick={onClose} className="btn btn-ghost">
                            {isNew ? "Cancelar" : "Fechar"}
                        </button>
                        {isNew && (
                            <button
                                type="button"
                                onClick={handleCreate}
                                disabled={busy}
                                className="btn btn-primary"
                            >
                                Criar tipo
                            </button>
                        )}
                    </div>
                </div>
            </div>

            <ConfirmDialog
                open={confirmingDelete}
                title="Excluir tipo"
                message={
                    usage > 0
                        ? `"${variationType?.name}" está em uso por ${usage} ${usage === 1 ? "variação" : "variações"}. Ele só pode ser excluído depois que nenhuma variação o usar.`
                        : `Excluir o tipo "${variationType?.name}" e as suas opções? Esta ação não pode ser desfeita.`
                }
                confirmLabel={usage > 0 ? "Tentar mesmo assim" : "Excluir"}
                onConfirm={handleDeleteType}
                onCancel={() => setConfirmingDelete(false)}
            />
        </Modal>
    )
}
