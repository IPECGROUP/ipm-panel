// src/App.jsx
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import Shell from "./components/layout/Shell.jsx";
import DashboardPage from "./pages/DashboardPage.jsx";
import PaymentRequestPage from "./pages/PaymentRequestPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import ModernLogin from "./pages/ModernLogin.jsx";
import { useAuth } from "./components/AuthProvider.jsx";
import { canOpenPage } from "./utils/pageAccess.js";
import ContractInformation from "./pages/ContractInformation.jsx";
import RequestDetailPage from "./pages/RequestDetailPage.jsx";
import Projects2Page from "./pages/Projects2Page.jsx";
import ProjectsPage from "./pages/ProjectsPage.jsx";
import TagsPage from "./pages/TagsPage.jsx";
import DefineBudgetCentersPage from "./pages/DefineBudgetCentersPage.jsx";
import UnitsPage from "./pages/UnitsPage.jsx";
import AccessManagementPage from "./pages/AccessManagementPage.jsx";
import BaseCurrenciesPage from "./pages/BaseCurrenciesPage.jsx";
import BaseInformationPage from "./pages/BaseInformationPage.jsx";
import DailyReportPage from "./pages/DailyReportPage.jsx";
import FinancialWorksheetPage from "./pages/FinancialWorksheetPage.jsx";
import ProjectFinancialParametersPage from "./pages/ProjectFinancialParametersPage.jsx";
import CostBreakdownPage from "./pages/CostBreakdownPage.jsx";
import FinancialCommitmentsPage from "./pages/FinancialCommitmentsPage.jsx";
import CashFlowForecastPage from "./pages/CashFlowForecastPage.jsx";
import LiquidityAllocationPage from "./pages/LiquidityAllocationPage.jsx";
import FinancialManagementDashboardPage from "./pages/FinancialManagementDashboardPage.jsx";
import BudgetAllocationPage from "./pages/BudgetAllocationPage.jsx";
import ReportsPage from "./pages/ReportsPage.jsx";
import LettersPage from "./pages/LettersPage.jsx";
import SupplyRequestPage from "./pages/SupplyRequestPage.jsx";
import PettyCashPage from "./pages/PettyCashPage.jsx";
import RoznegarPgae from "./pages/RoznegarPgae.jsx";
import NavPlaceholderPage from "./pages/NavPlaceholderPage.jsx";
import EquipmentIdentityPage from "./pages/EquipmentIdentityPage.jsx";
import ServiceMaintenancePage from "./pages/ServiceMaintenancePage.jsx";
import KnowledgeManagementDashboardPage from "./pages/KnowledgeManagementDashboardPage.jsx";
import TrainingResourcesPage from "./pages/TrainingResourcesPage.jsx";
import ProjectLessonsLearnedPage from "./pages/ProjectLessonsLearnedPage.jsx";
import SecurityAuditPage from "./pages/SecurityAuditPage.jsx";
import DocumentsManagementDashboardPage from "./pages/DocumentsManagementDashboardPage.jsx";
import DeliveryReceiptsPage from "./pages/DeliveryReceiptsPage.jsx";
import ContractsManagementDashboardPage from "./pages/ContractsManagementDashboardPage.jsx";
import ProjectManagementDashboardPage from "./pages/ProjectManagementDashboardPage.jsx";
import SupplyManagementDashboardPage from "./pages/SupplyManagementDashboardPage.jsx";

import BudgetCodesPage, {
  OfficePage,
  SitePage,
  FinancePage,
  CashPage,
  CapexPage,
} from "./pages/BudgetCodesPage.jsx";

const api = async (path, opt = {}) => {
  console.log("mock api called:", path, opt);

  await new Promise((r) => setTimeout(r, 200));

  if (path.startsWith("/centers/")) {
    return {
      items: [],
    };
  }

  return {};
};

function PrivateRoute({ children }) {
  const auth = useAuth();
  const user = auth?.user;
  const { pathname } = useLocation();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!canOpenPage(user, pathname)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function SupplyActionsRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/supply/request${search}`} replace />;
}

export default function App() {
  const { loading, user } = useAuth();
  if (loading) return null;

  return (
    <Routes>
      {/* صفحه لاگین خارج از شِل */}
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/login-test" element={<ModernLogin testMode />} />

      {/* بقیهٔ اپ داخل شِل + محافظ لاگین */}
      <Route
        element={
          <PrivateRoute>
            <Shell />
          </PrivateRoute>
        }
      >
        {/* داشبورد و درخواست پرداخت و ... */}
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/requests" element={<PaymentRequestPage />} />
        <Route path="/payment" element={<PaymentRequestPage />} />
        <Route path="/requests/:id" element={<RequestDetailPage />} />
        <Route path="/contracts/info" element={<ContractInformation />} />
        <Route path="/centers/contract-info" element={<ContractInformation />} />
        <Route path="/contracts/management-dashboard" element={<ContractsManagementDashboardPage />} />

        {/* پروژه‌ها */}
        <Route path="/projects/simple" element={<Projects2Page />} />
        <Route path="/centers/projects" element={<ProjectsPage />} />
        <Route path="/projects/cost-breakdown" element={<CostBreakdownPage />} />
        <Route path="/projects/financial-commitments" element={<FinancialCommitmentsPage />} />
        <Route path="/projects/daily-report" element={<DailyReportPage />} />
        <Route
          path="/projects/financial-worksheet"
          element={<FinancialWorksheetPage />}
        />
        <Route path="/projects/financial-parameters" element={<ProjectFinancialParametersPage />} />
        <Route path="/projects/project-management-dashboard" element={<ProjectManagementDashboardPage />} />
        <Route path="/projects/daily-log" element={<RoznegarPgae />} />
        <Route path="/letters" element={<LettersPage />} />
        <Route path="/documents/delivery-receipts" element={<DeliveryReceiptsPage />} />
        <Route path="/documents/management-dashboard" element={<DocumentsManagementDashboardPage />} />
        <Route path="/quality-management" element={<NavPlaceholderPage title="مدیریت سیستم‌ها" icon="/images/icons/modiriat-system.svg" />} />
        <Route path="/quality-management/systems" element={<NavPlaceholderPage title="مدیریت سیستم‌ها" icon="/images/icons/modiriat-system.svg" />} />
        <Route path="/quality-management/requirements" element={<NavPlaceholderPage title="الزامات و انطباق‌ها" icon="/images/icons/elzamat.svg" />} />
        <Route path="/quality-management/audits" element={<NavPlaceholderPage title="ممیزی و اقدام اصلاحی" icon="/images/icons/momaezi.svg" />} />
        <Route path="/quality-management/dashboard" element={<NavPlaceholderPage title="داشبورد مدیریت سیستم‌ها" icon="/images/icons/dashboard-12.svg" />} />
        <Route path="/knowledge-management/organizational-documents" element={<NavPlaceholderPage title="مستندات سازمانی" />} />
        <Route path="/knowledge-management/technical-standards" element={<NavPlaceholderPage title="استانداردهای فنی" />} />
        <Route path="/knowledge-management/template-library" element={<NavPlaceholderPage title="بانک الگوها" />} />
        <Route path="/knowledge-management/dashboard" element={<KnowledgeManagementDashboardPage />} />
        <Route path="/knowledge-management/project-lessons-learned" element={<ProjectLessonsLearnedPage />} />
        <Route path="/knowledge-management/equipment-library" element={<TrainingResourcesPage variant="library" />} />
        <Route path="/knowledge-management/training-resources" element={<TrainingResourcesPage />} />

        {/* بودجه‌بندی */}
        <Route path="/budget/centers" element={<DefineBudgetCentersPage />} />
        <Route path="/budget-allocation" element={<BudgetAllocationPage />} />
        <Route path="/budget/reports" element={<ReportsPage />} />
        <Route path="/finance/payment-request" element={<PaymentRequestPage />} />
        <Route path="/finance/tenkhah" element={<PettyCashPage />} />
        <Route path="/finance/liquidity-allocation" element={<LiquidityAllocationPage />} />
        <Route path="/finance/cash-flow-forecast" element={<CashFlowForecastPage />} />
        <Route path="/finance/financial-management-dashboard" element={<FinancialManagementDashboardPage />} />

        <Route path="/supply/request" element={<SupplyRequestPage />} />
        <Route path="/supply/supplier-evaluation" element={<NavPlaceholderPage title="ارزیابی تأمین‌کنندگان" />} />
        <Route path="/supply/actions" element={<SupplyActionsRedirect />} />
        <Route path="/supply/dashboard" element={<SupplyManagementDashboardPage />} />

        <Route path="/equipment/identity" element={<EquipmentIdentityPage />} />
        <Route path="/equipment/service-maintenance" element={<ServiceMaintenancePage />} />
        <Route path="/equipment/dashboard" element={<NavPlaceholderPage title="داشبورد مدیریت تجهیزات" icon="/images/icons/dashboard-12.svg" />} />

        <Route path="/executive-operations/daily-work-report" element={<NavPlaceholderPage title="گزارش کارکرد روزانه" />} />
        <Route path="/executive-operations/operation-history" element={<NavPlaceholderPage title="سوابق عملیات ها" />} />
        <Route path="/executive-operations/equipment-calibration" element={<NavPlaceholderPage title="کالیبراسیون تجهیزات" />} />

        <Route path="/operations/equipment" element={<NavPlaceholderPage title="ماشین آلات و تجهیزات" />} />
        <Route path="/operations/history" element={<NavPlaceholderPage title="سوابق عملیات" />} />

        {/* اطلاعات پایه */}
        <Route path="/base/units" element={<UnitsPage />} />
        <Route path="/base/access-management" element={<AccessManagementPage />} />
        <Route path="/admin/security-audit" element={<SecurityAuditPage />} />
        <Route path="/base/currencies" element={<BaseCurrenciesPage />} />
        <Route path="/base/tags" element={<TagsPage />} />
        <Route path="/base/information" element={<BaseInformationPage />} />
        <Route
          path="/base/budget-codes"
          element={
            <BudgetCodesPage
              api={api}
              title="کدهای بودجه دفتر"
              apiKey="office"
              prefix="OB-"
            />
          }
        />

        {/* مدیریت کاربران به تب کاربران در ساختار سازمانی منتقل شده است */}
        <Route path="/admin/users" element={<Navigate to="/base/units?tab=users" replace />} />

        {/* ریدایرکت ریشه به داشبورد */}
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
      </Route>

      {/* هر آدرسِ ناشناخته → داشبورد */}
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
