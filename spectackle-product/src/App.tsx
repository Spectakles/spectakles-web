import { useEffect, lazy, Suspense } from "react";
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import AsciiWavesBackground from "./components/AsciiWavesBackground";
import { usePlatform } from "./platform/context";
import AnalyticsTracker from "./components/AnalyticsTracker";

const About = lazy(() => import("./pages/About"));
const FAQ = lazy(() => import("./pages/FAQ"));
const ProductLayout = lazy(() => import("./platform/ProductLayout"));
const Workspace = lazy(() => import("./pages/Workspace"));
const InstitutionAdmin = lazy(() => import("./pages/InstitutionAdmin"));
const SessionReport = lazy(() => import("./pages/SessionReport"));
const AccountHelp = lazy(() => import("./pages/AccountHelp"));
const JoinInstitution = lazy(() => import("./pages/JoinInstitution"));
const GD = lazy(() => import("./pages/GD"));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}
function MarketingLayout() {
  return (
    <>
      <AsciiWavesBackground />
      <Layout>
        <Outlet />
      </Layout>
    </>
  );
}
function GDRoute() {
  const platform = usePlatform();
  if (!platform.ready) return <p role="status">Connecting…</p>;
  if (platform.error)
    return <p role="alert">{platform.error} Reload to try again.</p>;
  if (platform.status?.enabled && !platform.user)
    return <Navigate to="/workspace" replace />;
  return <GD key={platform.user?.uid || "local"} />;
}
export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AnalyticsTracker />
      <Suspense
        fallback={
          <p role="status" style={{ padding: 24 }}>
            Loading Spectakles…
          </p>
        }
      >
        <Routes>
          <Route element={<MarketingLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<About />} />
            <Route path="/faq" element={<FAQ />} />
          </Route>
          <Route element={<ProductLayout />}>
            <Route path="/workspace" element={<Workspace />} />
            <Route path="/admin" element={<InstitutionAdmin />} />
            <Route path="/reports/:sessionId" element={<SessionReport />} />
            <Route path="/join" element={<JoinInstitution />} />
            <Route path="/reset-password" element={<AccountHelp />} />
            <Route path="/verify-email" element={<AccountHelp verification />} />
            <Route path="/gd" element={<GDRoute />} />
            <Route path="/gd/dev" element={<GDRoute />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
