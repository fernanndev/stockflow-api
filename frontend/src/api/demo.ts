import { api } from "./client"
import type { AuthToken } from "../types"

export interface DemoInfo {
    enabled: boolean
}

// public: tells whether this server is the public demonstration
export async function getDemoInfo(): Promise<DemoInfo> {
    const response = await api.get<DemoInfo>("/demo/")
    return response.data
}

// enters as the shared demo user, no password
export async function demoLogin(): Promise<AuthToken> {
    const response = await api.post<AuthToken>("/demo/login")
    return response.data
}
