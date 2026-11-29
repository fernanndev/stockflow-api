import { swatchColor } from "../utils/variations"

// a small color dot before an option of a "Cor" type (Preta, Rosa...); nothing for other types
export function OptionDot({ typeName, optionName }: { typeName: string; optionName: string }) {
    const color = swatchColor(typeName, optionName)

    if (!color) return null

    return (
        <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-slate-900/20"
            style={{ backgroundColor: color }}
        />
    )
}
