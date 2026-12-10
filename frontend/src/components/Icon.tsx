export type IconName =
    | "home"
    | "receipt"
    | "users"
    | "chart"
    | "box"
    | "tag"
    | "swap"
    | "package"
    | "plus"
    | "dots"
    | "chevron"
    | "logout"
    | "palette"
    | "check"
    | "key"
    | "layers"
    | "close"
    | "arrowUp"
    | "arrowDown"
    | "grid"
    | "list"
    | "search"
    | "alert"
    | "trash"
    | "eye"
    | "eyeOff"

// simple line icons (24x24), drawn with the current text color
const PATHS: Record<IconName, string> = {
    home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
    receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6",
    users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20v-1a5.5 5.5 0 0 1 5.5-5.5h2A5.5 5.5 0 0 1 15.5 19v1M16 4.3a3.5 3.5 0 0 1 0 6.4M18.5 14a5 5 0 0 1 3 4.6V20",
    chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
    box: "M21 8l-9-5-9 5v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8",
    tag: "M3 12V4h8l10 10-8 8L3 12zM7.5 7.5h.01",
    swap: "M7 4v16M7 4L3 8M7 4l4 4M17 20V4M17 20l-4-4M17 20l4-4",
    package: "M3 7l9-4 9 4-9 4-9-4zM3 7v10l9 4 9-4V7M12 11v10",
    plus: "M12 5v14M5 12h14",
    dots: "M5 12h.01M12 12h.01M19 12h.01",
    chevron: "M6 9l6 6 6-6",
    logout: "M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4",
    check: "M5 13l4 4L19 7",
    key: "M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3",
    layers: "M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5",
    close: "M6 6l12 12M18 6L6 18",
    arrowUp: "M12 19V5M5 12l7-7 7 7",
    arrowDown: "M12 5v14M19 12l-7 7-7-7",
    grid: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
    list: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
    search: "M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14zM20 20l-3.5-3.5",
    alert: "M12 3l10 18H2zM12 10v5M12 18h.01",
    trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
    eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
    eyeOff: "M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2",
    palette: "M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.7 1.6-1.4 0-1-.8-1.3-.8-2.2 0-1 .8-1.6 1.8-1.6H17a4 4 0 0 0 4-4c0-4.4-4-8.8-9-8.8zM7.5 12h.01M9.5 8h.01M14.5 8h.01",
}

export function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            className={className}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d={PATHS[name]} />
        </svg>
    )
}
