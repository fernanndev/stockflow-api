import { useEffect, useState } from "react"
import { getLoyaltyRules, updateLoyaltyRules } from "../api/store"
import type { LoyaltyMode, LoyaltyRules } from "../types"

interface LoyaltySettingsProps {
    // the page shows the "saved" notice
    onSaved: (message: string) => void
}

const MODES: { value: LoyaltyMode; label: string }[] = [
    { value: "purchases", label: "Número de compras" },
    { value: "amount", label: "Valor gasto (R$)" },
]

// "12,5" and "12.5" both work
function toNumber(text: string): number {
    return Number(text.replace(",", "."))
}

function toText(value: number): string {
    return String(value).replace(".", ",")
}

export function LoyaltySettings({ onSaved }: LoyaltySettingsProps) {
    const [saved, setSaved] = useState<LoyaltyRules | null>(null)
    const [enabled, setEnabled] = useState(false)
    const [mode, setMode] = useState<LoyaltyMode>("purchases")
    const [threshold, setThreshold] = useState("10")
    const [percent, setPercent] = useState("10")

    const [loadError, setLoadError] = useState<string | null>(null)
    const [saveError, setSaveError] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)

    function fill(rules: LoyaltyRules) {
        setSaved(rules)
        setEnabled(rules.enabled)
        setMode(rules.mode)
        setThreshold(toText(rules.threshold))
        setPercent(toText(rules.percent))
    }

    useEffect(() => {
        getLoyaltyRules()
            .then(fill)
            .catch(() => setLoadError("Não foi possível carregar as regras de fidelidade."))
    }, [])

    const thresholdNumber = toNumber(threshold)
    const percentNumber = toNumber(percent)

    const thresholdValid =
        threshold.trim() !== "" &&
        thresholdNumber > 0 &&
        // "3,5 compras" makes no sense
        (mode === "amount" || Number.isInteger(thresholdNumber))
    const percentValid = percent.trim() !== "" && percentNumber >= 0 && percentNumber <= 100

    const dirty =
        saved !== null &&
        (enabled !== saved.enabled ||
            mode !== saved.mode ||
            thresholdNumber !== saved.threshold ||
            percentNumber !== saved.percent)

    async function handleSave() {
        setSaveError(null)
        setSaving(true)

        try {
            fill(
                await updateLoyaltyRules({
                    enabled,
                    mode,
                    threshold: thresholdNumber,
                    percent: percentNumber,
                }),
            )
            onSaved("Regras de fidelidade salvas.")
        } catch {
            setSaveError("Não foi possível salvar as regras. Tente novamente.")
        } finally {
            setSaving(false)
        }
    }

    const goalText =
        mode === "purchases"
            ? `a cada ${thresholdValid ? thresholdNumber : "…"} compras`
            : `a cada R$ ${thresholdValid ? toText(thresholdNumber) : "…"} gastos`

    return (
        <section className="card space-y-5 p-5 sm:p-6">
            <div>
                <h2 className="text-base font-semibold text-slate-900">Fidelidade</h2>
                <p className="mt-1 text-xs text-slate-500">
                    Quando o cliente atinge a meta, o sistema avisa que ele tem direito a um
                    desconto. Quem decide se dá o desconto, e de quanto, é você, na hora.
                </p>
            </div>

            {loadError && <p className="text-sm text-red-600">{loadError}</p>}

            {!loadError && saved === null && <p className="text-sm text-slate-500">Carregando...</p>}

            {saved !== null && (
                <>
                    <label className="flex items-center gap-3 text-sm font-medium text-slate-900">
                        <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(e) => setEnabled(e.target.checked)}
                            className="h-4 w-4"
                        />
                        Usar o programa de fidelidade nesta loja
                    </label>

                    <div className={`space-y-5 ${enabled ? "" : "opacity-50"}`}>
                        <div>
                            <label htmlFor="loyalty-mode" className="ui-label">
                                A meta conta
                            </label>
                            <select
                                id="loyalty-mode"
                                value={mode}
                                disabled={!enabled}
                                onChange={(e) => setMode(e.target.value as LoyaltyMode)}
                                className="ui-input w-full sm:w-72"
                            >
                                {MODES.map((option) => (
                                    <option key={option.value} value={option.value}>
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <label htmlFor="loyalty-threshold" className="ui-label">
                                    {mode === "purchases"
                                        ? "Compras para atingir a meta"
                                        : "Valor para atingir a meta (R$)"}
                                </label>
                                <input
                                    id="loyalty-threshold"
                                    inputMode="decimal"
                                    value={threshold}
                                    disabled={!enabled}
                                    onChange={(e) => setThreshold(e.target.value)}
                                    className="ui-input w-full"
                                />
                                {!thresholdValid && (
                                    <p className="mt-1 text-xs text-red-600">
                                        {mode === "purchases"
                                            ? "Use um número inteiro maior que zero."
                                            : "Use um valor maior que zero."}
                                    </p>
                                )}
                            </div>

                            <div>
                                <label htmlFor="loyalty-percent" className="ui-label">
                                    Desconto sugerido (%)
                                </label>
                                <input
                                    id="loyalty-percent"
                                    inputMode="decimal"
                                    value={percent}
                                    disabled={!enabled}
                                    onChange={(e) => setPercent(e.target.value)}
                                    className="ui-input w-full"
                                />
                                {!percentValid ? (
                                    <p className="mt-1 text-xs text-red-600">Use um valor de 0 a 100.</p>
                                ) : (
                                    <p className="mt-1 text-xs text-slate-500">
                                        Só uma sugestão: na venda você escolhe qualquer valor. Use 0
                                        para não sugerir nada.
                                    </p>
                                )}
                            </div>
                        </div>

                        <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                            Exemplo: {goalText}, o cliente ganha direito a um desconto
                            {percentValid && percentNumber > 0
                                ? ` (sugestão: ${toText(percentNumber)}%)`
                                : ""}
                            . Depois que você der o benefício, a contagem do cliente volta a zero.
                        </p>
                    </div>

                    {saveError && <p className="text-sm text-red-600">{saveError}</p>}

                    <div className="flex items-center justify-end gap-3">
                        {dirty && (
                            <span className="mr-auto text-xs text-amber-700">
                                Alterações ainda não salvas.
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={handleSave}
                            disabled={!dirty || !thresholdValid || !percentValid || saving}
                            className="btn btn-primary"
                        >
                            {saving ? "Salvando..." : "Salvar fidelidade"}
                        </button>
                    </div>
                </>
            )}
        </section>
    )
}
