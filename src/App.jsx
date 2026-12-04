import React, { useEffect, useContext } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation, Outlet, Navigate } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';

// --- Core Components ---
import Header from './components/Header';
import Footer from './components/Footer';
import ScrollToTop from './components/ScrollToTop';
import ProtectedRoute from './components/auth/ProtectedRoute';
import PermissionRoute from './components/admin/PermissionRoute';
import ShopPage from './pages/ShopPage';
import ProductDetailPage from './pages/ProductDetailPage';
import FbtManagementPage from './pages/admin/FbtManagementPage';
import FloatingCartButton from './components/FloatingCartButton';
import Contact from './pages/Contact';
import Shipping from './pages/ShippingDeliveryFooter';
import RefundPolicy from './pages/RefundPolicy';
import PrivacyPolicy from './pages/PrivacyPolicy';
import Shop from './pages/ShopPage';
import AboutUs from './pages/AboutUs';
import FaqPage from './pages/FaqPage';
import Brands from './pages/Brands';
import WhatsAppWidget from './components/WhatsAppWidget';
import ConcernPage from './pages/ConcernPage';
import NotFoundPage from './pages/NotFoundPage';
import RouteSeo from './components/RouteSeo';

// --- Context Providers ---
import { AuthProvider, AuthContext } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { Toaster } from 'react-hot-toast';
import { PermissionProvider } from "./context/PermissionContext";

// --- Main Pages ---
import Home from './pages/Home';
import Cart from './pages/Cart';
import AuthPage from './pages/AuthPage';
import OAuth2Callback from './pages/OAuth2Callback';
import Checkout from './pages/Checkout';

// --- User Dashboard Pages ---
import DashboardLayout from './pages/dashboard/DashboardLayout';
import DashboardHome from './pages/dashboard/DashboardHome';
import Orders from './pages/dashboard/Orders';
import OrderDetail from './pages/dashboard/OrderDetail';
import Address from './pages/dashboard/Address';
import AccountDetails from './pages/dashboard/AccountDetails';
import ChangePassword from './pages/dashboard/ChangePassword';

// --- Admin Dashboard Pages ---
import AdminDashboardLayout from './pages/admin/AdminDashboardLayout';
import AdminHome from './pages/admin/AdminHome';
import ProductManagement from './pages/admin/ProductManagement';
import UserManagement from './pages/admin/UserManagement';
import AdminOrders from './pages/admin/orders/AdminOrders';
import AdminOrderDetails from "./pages/admin/orders/AdminOrderDetails";
import FinanceLayout from './pages/admin/finance/FinanceLayout';
import FinanceOverview from './pages/admin/finance/FinanceOverview';
import FinanceTransactions from './pages/admin/finance/FinanceTransactions';
import FinanceExpenseForm from './pages/admin/finance/FinanceExpenseForm';
import FinanceExpenseList from './pages/admin/finance/FinanceExpenseList';
import FinanceReport from './pages/admin/finance/FinanceReport';
import FinanceSettlements from './pages/admin/finance/FinanceSettlements';
import FinanceCOD from './pages/admin/finance/FinanceCOD';
import FinanceProfitLoss from './pages/admin/finance/FinanceProfitLoss';
import FinanceGateways from './pages/admin/finance/FinanceGateways';
import FinancePlaceholder from './pages/admin/finance/FinancePlaceholder';
import CourierPickups from './pages/admin/courier/CourierPickups';
import CourierProviders from './pages/admin/courier/CourierProviders';
import PathaoStores from './pages/admin/courier/PathaoStores';
import CouponManagement from './pages/admin/coupons/CouponManagement';
import AddProduct from './pages/admin/AddProduct';
import EditProductPage from './pages/admin/EditProductPage';
import Wishlist from './pages/Wishlist';
import OrderSuccess from './pages/OrderSuccess';
import RoleManagement from './components/admin/user/RolesPanel';
import CreateOrder from "./pages/admin/orders/CreateOrder";
import HomepageManager from './pages/admin/homepage/HomepageManager';
import CatalogManager from './pages/admin/catalog/CatalogManager';

// --- Helper Component to Handle Meta Pixel Tracking ---
const PixelTracker = () => {
    const location = useLocation();

    useEffect(() => {
        if (window.fbq) {
            window.fbq('track', 'PageView');
        }
    }, [location]);

    return null;
};

// --- Helper Component to Handle Google Analytics Page View Tracking ---
// gtag's initial config call in public/index.html only fires once, on the
// very first load. This is a client-side-routed SPA, so without this,
// GA would never see any page after that first one.
const GaTracker = () => {
    const location = useLocation();

    useEffect(() => {
        if (window.gtag) {
            window.gtag('event', 'page_view', {
                page_path: location.pathname + location.search,
                page_location: window.location.href,
                page_title: document.title,
            });
        }
    }, [location]);

    return null;
};

// --- Helper Component to Hide Cart on Specific Routes ---
const ConditionalFloatingCart = () => {
    const location = useLocation();
    const hideOnRoutes = ['/checkout'];

    if (hideOnRoutes.includes(location.pathname)) {
        return null;
    }

    return <FloatingCartButton />;
};

// --- STAFF DASHBOARD REDIRECT INTERCEPTOR ---
const StaffDashboardRedirect = () => {
    const { user } = useContext(AuthContext);

    // Extract roles safely whether backend sends an array, Set, or single string
    let userRoles = [];
    if (user) {
        if (Array.isArray(user.roles)) {
            userRoles = user.roles;
        } else if (user.roles instanceof Set) {
            userRoles = Array.from(user.roles);
        } else if (user.role) {
            userRoles = [user.role];
        }
    }

    const normalizedRoles = userRoles.map(r => {
        const roleStr = typeof r === 'string' ? r : r.name || '';
        return roleStr.replace(/^ROLE_/, '').toUpperCase();
    });

    // If user is Admin, Manager, or Staff, bounce them to /admin panel
    if (normalizedRoles.includes('ADMIN') || normalizedRoles.includes('MANAGER') || normalizedRoles.includes('STAFF')) {
        return <Navigate to="/admin" replace />;
    }

    // Otherwise, render standard user dashboard layout
    return <DashboardLayout />;
};

// --- Layout for Public & User Dashboard Pages ---
const PublicLayout = () => {
    return (
        <>
            <Header />
            <ConditionalFloatingCart />
            <main>
                <Outlet />
            </main>
            <Footer />
            <WhatsAppWidget />
        </>
    );
};

function App() {
    return (
        <HelmetProvider>
            <Router>
                <PixelTracker />
                <GaTracker />
                <ScrollToTop />
                <RouteSeo />
                <AuthProvider>
                    <PermissionProvider>
                        <CartProvider>
                            <WishlistProvider>
                                <Toaster position="top-center" reverseOrder={false} />

                                <Routes>
                                    {/* ========================================== */}
                                    {/* --- PUBLIC & USER ROUTES (Has Header) --- */}
                                    {/* ========================================== */}
                                    <Route element={<PublicLayout />}>

                                        {/* --- Public Routes --- */}
                                        <Route path="/" element={<Home />} />
                                        <Route path="/shop" element={<Shop />} />
                                        {/* Google had indexed/guessed /products; send it to the real listing page */}
                                        <Route path="/products" element={<Navigate to="/shop" replace />} />
                                        <Route path="/register" element={<Navigate to="/login" replace />} />
                                        <Route path="/contact" element={<Contact />} />
                                        <Route path="/shipping-delivery" element={<Shipping />} />
                                        <Route path="/refund-policy" element={<RefundPolicy />} />
                                        <Route path="/privacy-policy" element={<PrivacyPolicy />} />
                                        <Route path="/about" element={<AboutUs />} />
                                        <Route path="/faq" element={<FaqPage />} />
                                        <Route path="/brands" element={<Brands />} />
                                        <Route path="/concern/:slug" element={<ConcernPage />} />
                                        <Route path="/cart" element={<Cart />} />
                                        <Route path="/login" element={<AuthPage />} />
                                        <Route path="/oauth2/callback" element={<OAuth2Callback />} />
                                        <Route path="/brand/:slug" element={<ShopPage />} />
                                        <Route path="/category/:slug" element={<ShopPage />} />
                                        <Route path="/subcategory/:slug" element={<ShopPage />} />
                                        <Route path="/product/:slug" element={<ProductDetailPage />} />
                                        <Route path="/checkout" element={<ProtectedRoute allowedRoles={['GUEST', 'USER', 'ADMIN', 'ROLE_GUEST', 'ROLE_USER', 'ROLE_ADMIN']}><Checkout /></ProtectedRoute>}/>
                                        <Route path="/wishlist" element={<ProtectedRoute allowedRoles={['USER', 'ADMIN', 'ROLE_USER', 'ROLE_ADMIN']}><Wishlist /></ProtectedRoute>}/>
                                        <Route path="/order-success/:orderId" element={<ProtectedRoute allowedRoles={['GUEST', 'USER', 'ADMIN', 'ROLE_GUEST', 'ROLE_USER', 'ROLE_ADMIN']}><OrderSuccess /></ProtectedRoute>} />

                                        {/* --- User Dashboard Routes --- */}
                                        <Route element={<ProtectedRoute allowedRoles={['USER', 'ADMIN', 'MANAGER', 'STAFF', 'ROLE_USER', 'ROLE_ADMIN', 'ROLE_MANAGER', 'ROLE_STAFF']} />}>
                                            <Route path="/dashboard" element={<StaffDashboardRedirect />}>
                                                <Route index element={<DashboardHome />} />
                                                <Route path="orders" element={<Orders />} />
                                                <Route path="orders/:orderId" element={<OrderDetail />} />
                                                <Route path="address" element={<Address />} />
                                                <Route path="account-details" element={<AccountDetails />} />
                                                <Route path="change-password" element={<ChangePassword />} />
                                            </Route>
                                        </Route>

                                        {/* --- 404: any unknown URL (must stay LAST inside PublicLayout) --- */}
                                        <Route path="*" element={<NotFoundPage />} />

                                    </Route> {/* End of PublicLayout */}


                                    {/* ========================================== */}
                                    {/* --- ADMIN, MANAGER & STAFF ROUTES --- */}
                                    {/* ========================================== */}
                                    <Route element={<ProtectedRoute allowedRoles={['ADMIN', 'ROLE_ADMIN', 'MANAGER', 'ROLE_MANAGER', 'STAFF', 'ROLE_STAFF']} />}>
                                        <Route path="/admin" element={<AdminDashboardLayout />}>

                                            {/* === Every page below is guarded by the Roles & Permissions matrix (Admin always passes) === */}
                                            <Route index element={<AdminHome />} />

                                            <Route element={<PermissionRoute perm={11} />}>
                                                <Route path="products" element={<ProductManagement />} />
                                                <Route path="products/add" element={<AddProduct />} />
                                                <Route path="/admin/products/edit/:id" element={<EditProductPage />} />
                                            </Route>

                                            <Route element={<PermissionRoute any={[1, 2]} />}>
                                                <Route path="users" element={<UserManagement />} />
                                            </Route>

                                            <Route element={<PermissionRoute perm={4} />}>
                                                <Route path="orders" element={<AdminOrders />} />
                                                <Route path="orders/:orderId" element={<AdminOrderDetails />} />
                                            </Route>
                                            <Route element={<PermissionRoute perm={14} />}>
                                                <Route path="orders/new" element={<CreateOrder />} />
                                            </Route>

                                            <Route element={<PermissionRoute perm={10} />}>
                                                <Route path="frequently-bought-together" element={<FbtManagementPage />} />
                                            </Route>

                                            <Route element={<PermissionRoute perm={3} />}>
                                                <Route path="roles" element={<RoleManagement />} />
                                            </Route>

                                            <Route element={<PermissionRoute perm={8} />}>
                                                <Route path="coupons" element={<CouponManagement />} />
                                            </Route>

                                            <Route element={<PermissionRoute perm={15} />}>
                                                <Route path="courier" element={<Navigate to="/admin/courier/providers" replace />} />
                                                <Route path="courier/providers" element={<CourierProviders />} />
                                                <Route path="courier/pathao-stores" element={<PathaoStores />} />
                                                <Route path="courier/pickups" element={<CourierPickups />} />
                                            </Route>

                                            <Route element={<PermissionRoute perm={9} />}>
                                            <Route path="accounting" element={<FinanceLayout />}>
                                                <Route index element={<FinanceOverview />} />
                                                <Route path="report" element={<FinanceReport />} />
                                                <Route path="transactions" element={<FinanceTransactions />} />
                                                <Route path="settlements" element={<FinanceSettlements />} />
                                                <Route path="cod" element={<FinanceCOD />} />
                                                <Route path="refunds" element={<FinancePlaceholder title="Refunds" sub="Track and process customer refunds" body="Wire this up to a real refunds table once you're ready — it needs its own backend workflow separate from order cancellation." />} />
                                                <Route path="expenses/new" element={<FinanceExpenseForm />} />
                                                <Route path="expenses" element={<FinanceExpenseList />} />
                                                <Route path="payroll" element={<FinancePlaceholder title="Payroll" sub="Staff salaries and disbursements" body="Payroll needs its own employee records and disbursement history before this can be real — a bigger module than the others." />} />
                                                <Route path="profit-loss" element={<FinanceProfitLoss />} />
                                                <Route path="vat-ait" element={<FinancePlaceholder title="VAT & AIT" sub="Tax withheld across all your expenses" body="The numbers already exist on every expense you record — this view just needs to be built to aggregate and export them." />} />
                                                <Route path="gateways" element={<FinanceGateways />} />
                                            </Route>
                                            </Route>

                                            <Route element={<PermissionRoute perm={12} />}>
                                                <Route path="homepage" element={<HomepageManager />} />
                                            </Route>

                                            <Route element={<PermissionRoute perm={13} />}>
                                                <Route path="catalog" element={<CatalogManager />} />
                                            </Route>

                                        </Route>
                                    </Route>

                                </Routes>
                            </WishlistProvider>
                        </CartProvider>
                    </PermissionProvider>
                </AuthProvider>
            </Router>
        </HelmetProvider>
    );
}

export default App;