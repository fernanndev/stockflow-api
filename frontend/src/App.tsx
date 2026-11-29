import { Routes, Route } from "react-router-dom"
import { ProtectedRoute } from "./components/ProtectedRoute"
import { Layout } from "./components/Layout"
import { LoginPage } from "./pages/LoginPage"
import { DashboardPage } from "./pages/DashboardPage"
import { CategoriesPage } from "./pages/Categories"
import { ProductsPage } from "./pages/ProductsPage"
import { StockMovementsPage } from "./pages/StockMovementsPage"
import { PackagingsPage } from "./pages/PackagingsPage"
import { SalesPage } from "./pages/SalesPage"
import { NewSalePage } from "./pages/NewSalePage"
import { CustomersPage } from "./pages/CustomersPage"
import { ResultPage } from "./pages/ResultPage"
import { StoreSettingsPage } from "./pages/StoreSettingsPage"
import { ChangePasswordPage } from "./pages/ChangePasswordPage"
import { VariationTypesPage } from "./pages/VariationTypesPage"
import { ProductVariantsPage } from "./pages/ProductVariantsPage"
import { ConvertVariationsPage } from "./pages/ConvertVariationsPage"

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/variation-types" element={<VariationTypesPage />} />
          <Route path="/products/:productId/variants" element={<ProductVariantsPage />} />
          <Route path="/products/:productId/convert" element={<ConvertVariationsPage />} />
          <Route path="/stock-movements" element={<StockMovementsPage />} />
          <Route path="/packagings" element={<PackagingsPage />} />
          <Route path="/sales" element={<SalesPage />} />
          <Route path="/sales/new" element={<NewSalePage />} />
          <Route path="/customers" element={<CustomersPage />} />
          <Route path="/result" element={<ResultPage />} />
          <Route path="/store-settings" element={<StoreSettingsPage />} />
          <Route path="/change-password" element={<ChangePasswordPage />} />
        </Route>
      </Route>
    </Routes>
  )
}

export default App
