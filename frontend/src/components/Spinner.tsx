export function Spinner({ label = "Carregando" }: { label?: string }) {
    return (
        <span
            role="status"
            aria-label={label}
            className="inline-block h-9 w-9 animate-spin rounded-full border-4 border-brand-100 border-t-brand-700 motion-reduce:animate-none"
        />
    )
}
