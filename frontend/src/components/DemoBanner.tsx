import { Icon } from "./Icon"

// the strip on top of every screen of the public demo
export function DemoBanner() {
    return (
        <div
            role="note"
            className="flex items-center justify-center gap-2 bg-amber-100 px-4 py-2 text-center text-xs font-medium text-amber-900 sm:text-sm"
        >
            <Icon name="alert" className="hidden h-4 w-4 shrink-0 sm:block" />
            <span>
                Demonstração do StockFlow: os dados são fictícios e <strong>apagados todos os dias</strong>.
                Fique à vontade para testar.
            </span>
        </div>
    )
}
