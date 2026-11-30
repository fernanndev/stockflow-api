import { useEffect, useState } from "react"

import { getDemoInfo } from "../api/demo"

// asked once per page load and shared by every screen that needs it
let request: Promise<boolean> | null = null

function isDemo(): Promise<boolean> {
    request ??= getDemoInfo()
        .then((info) => info.enabled)
        // an old server without the route, or no connection: it is not the demo
        .catch(() => false)

    return request
}

// true only on the public demonstration server
export function useDemo(): boolean {
    const [demo, setDemo] = useState(false)

    useEffect(() => {
        let active = true

        isDemo().then((value) => {
            if (active) setDemo(value)
        })

        return () => {
            active = false
        }
    }, [])

    return demo
}
