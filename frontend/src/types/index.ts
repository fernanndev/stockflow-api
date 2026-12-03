export interface User {
    id: number
    name: string
    email: string
}

export interface Category {
    id: number
    name: string
}

export interface Lot {
    id: number
    quantity: number
    expiration_date: string | null
}

// one option of a variation, with the type it belongs to (Tamanho: G)
export interface VariationOptionRef {
    id: number
    name: string
    type_id: number
    type_name: string
}

export interface Variation {
    id: number
    name: string
    stock_quantity: number
    lots: Lot[]
    barcode: string | null
    // empty for old variations typed by hand ("G Preta")
    options: VariationOptionRef[]
}

export interface VariationOption {
    id: number
    name: string
    position: number
    // how many variations use this option
    usage_count: number
}

export interface VariationType {
    id: number
    name: string
    usage_count: number
    options: VariationOption[]
}

export interface PlannedVariation {
    name: string
    option_ids: number[]
    // already exists in the product: it is skipped, never recreated
    exists: boolean
}

export interface GenerationPreview {
    total: number
    to_create: number
    existing: number
    removes_default: boolean
    variations: PlannedVariation[]
}

export interface GenerationResult {
    created: number
    skipped: number
    removed_default: boolean
    variations: Variation[]
}

export interface ConversionSuggestion {
    variation_id: number
    name: string
    option_ids: number[]
    matched: boolean
}

export interface ConversionResult {
    converted: number
    variations: Variation[]
}

export interface Product {
    id: number
    name: string
    description: string | null
    price: number
    cost_price: number | null
    // empty = automatic (cash price + the card surcharge); filled = edited by hand
    card_price: number | null
    unit_profit: number | null
    stock_quantity: number
    minimum_stock: number
    size: string | null
    expiration_date: string | null
    image_url: string | null
    created_at: string
    last_sold_at: string | null
    category: Category
    variations: Variation[]
}

export interface Packaging {
    id: number
    name: string
    stock_quantity: number
    unit_cost: number
    image_url: string | null
}

export type MovementReason =
    | "sale"
    | "gift"
    | "expired"
    | "loss"
    | "other"
    | "sale_canceled"


export interface StockMovement { 
    id: number
    product_id: number
    variation_id: number
    type: "in" | "out"
    quantity: number
    reason: MovementReason | null
    sale_id: number | null
    created_at: string
    product: Product
}

export interface AuthToken {
    access_token: string
    token_type: string
}

export interface DashboardResponse {
    total_products: number
    total_categories: number
    total_stock_value: number
    projected_profit: number
    low_stock_count: number
    expiring_count: number
}

export type PaymentMethod = "pix" | "cash" | "credit_card" | "debit_card" | "other"

export type SaleStatus = "completed" | "canceled"

export interface SaleItem {
    id: number
    product_id: number | null
    variation_id: number | null
    product_name: string
    variation_name: string
    quantity: number
    unit_price: number
    unit_cost: number | null
    is_gift: boolean
}

export interface SalePackaging {
    id: number
    packaging_id: number | null
    packaging_name: string
    quantity: number
    unit_cost: number
}

export interface SalePayment {
    id: number
    amount: number
    method: PaymentMethod
    created_at: string
}

export interface Sale {
    id: number
    created_at: string
    customer_name: string | null
    customer_phone: string | null
    status: SaleStatus
    canceled_at: string | null
    items: SaleItem[]
    packagings: SalePackaging[]
    payments: SalePayment[]
    // the items before the discount; total = subtotal - discount
    subtotal: number
    discount: number
    total: number
    paid_amount: number
    balance: number
}

export interface SaleList {
    sales: Sale[]
    total_sold: number
    total_paid: number
    total_open: number
}

export type LoyaltyMode = "purchases" | "amount"

// the rules each store edits; the percent is only a value suggested to the seller
export interface LoyaltyRules {
    enabled: boolean
    mode: LoyaltyMode
    threshold: number
    percent: number
}

// where one customer stands; null while the store's program is turned off
export interface LoyaltyProgress {
    mode: LoyaltyMode
    current: number
    threshold: number
    percent: number
    eligible: boolean
}

export interface Customer {
    id: number
    name: string
    phone: string | null
    notes: string | null
    purchases: number
    total_spent: number
    last_purchase_at: number
    open_balance: number
    loyalty: LoyaltyProgress | null
}

export interface CustomerDetail extends Customer {
    sales: Sale[]
}

export interface ResultReport {
    sales_count: number
    revenue: number
    received: number
    open_balance: number
    products_cost: number
    packagings_cost: number
    gifts_cost: number
    losses_cost: number
    profit: number
    gifts_forgone_revenue: number
    // already out of the revenue: shown apart, for information
    discounts_given: number
    items_without_cost: number
}

export interface StoreSettings {
    id: number
    name: string
    primary_color: string
    background_color: string
    surface_color: string
    logo_url: string | null
}

export interface StorePlan {
    max_stores: number
    total_stores: number
}
