import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Database,
  FileSpreadsheet,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  Package,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Truck,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AiAnalystDrawer } from './components/AiAnalystDrawer';
import { GlobalFilterBar } from './components/GlobalFilterBar';
import { UploadWizardModal } from './components/UploadWizardModal';
import { computeAnalytics } from './engine/analyticsEngine';
import { generateSyntheticOlistDemoDataset } from './engine/demoData';
import type { GlobalFilters, NavSection, OlistDataset } from './engine/types';
import { CustomerIntelligenceView } from './views/CustomerIntelligenceView';
import { CustomerReviewsView } from './views/CustomerReviewsView';
import { DataExplorerView } from './views/DataExplorerView';
import { DataQualityView } from './views/DataQualityView';
import { DeliveryOperationsView } from './views/DeliveryOperationsView';
import { KpiDictionaryView } from './views/KpiDictionaryView';
import { OverviewView } from './views/OverviewView';
import { ProductAnalyticsView } from './views/ProductAnalyticsView';
import { ReportsExportsView } from './views/ReportsExportsView';
import { RevenueView } from './views/RevenueView';
import { SellerAnalyticsView } from './views/SellerAnalyticsView';
import { SettingsView } from './views/SettingsView';

const INITIAL_FILTERS: GlobalFilters = {
  dateStart: '',
  dateEnd: '',
  state: '',
  category: '',
  sellerId: '',
  orderStatus: '',
  paymentType: '',
  searchQuery: '',
};

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'revenue', label: 'Revenue Analytics', icon: BarChart3 },
  { id: 'customers', label: 'Customer Intelligence', icon: Users },
  { id: 'products', label: 'Product Analytics', icon: Package },
  { id: 'sellers', label: 'Seller Analytics', icon: Store },
  { id: 'delivery', label: 'Delivery & Operations', icon: Truck },
  { id: 'reviews', label: 'Customer Reviews', icon: MessageSquareText },
  { id: 'kpi-dictionary', label: 'KPI Dictionary', icon: BookOpen },
  { id: 'explorer', label: 'Data Explorer', icon: Database },
  { id: 'quality', label: 'Data Quality', icon: ShieldCheck },
  { id: 'reports', label: 'Reports & Exports', icon: FileSpreadsheet },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [dataset, setDataset] = useState<OlistDataset>(() => generateSyntheticOlistDemoDataset());
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [filters, setFilters] = useState<GlobalFilters>(INITIAL_FILTERS);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [uploadWizardOpen, setUploadWizardOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotificationsOpen(false);
        setProfileOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Memoize analytics so expensive aggregations only recompute when dataset or filters change
  const analytics = useMemo(() => computeAnalytics(dataset, filters), [dataset, filters]);

  const handleApplyDataset = (nextDataset: OlistDataset) => {
    setDataset(nextDataset);
    setFilters(INITIAL_FILTERS);
  };

  const handleRestoreDemo = () => {
    setDataset(generateSyntheticOlistDemoDataset());
    setFilters(INITIAL_FILTERS);
  };

  // Real data-driven alerts (no fake telemetry)
  const alerts = useMemo(() => {
    const items: Array<{ id: string; title: string; detail: string; target: NavSection }> = [];
    const totalOrphans = analytics.dataQuality.referentialChecks.reduce(
      (s, r) => s + r.orphanCount,
      0
    );
    if (totalOrphans > 0) {
      items.push({
        id: 'orphan-records',
        title: `${totalOrphans} Referential Integrity Issue${totalOrphans > 1 ? 's' : ''}`,
        detail: 'Orphan foreign keys detected during schema audit.',
        target: 'quality',
      });
    }
    if (analytics.deliveryOperations.deliveredMissingTimestamps > 0) {
      items.push({
        id: 'missing-ts',
        title: `${analytics.deliveryOperations.deliveredMissingTimestamps} Delivered Orders Missing Timestamp`,
        detail: 'Excluded from SLA delay calculations.',
        target: 'delivery',
      });
    }
    if (analytics.kpis.lateDeliveryRate > 10) {
      items.push({
        id: 'late-sla',
        title: `Late Delivery Rate at ${analytics.kpis.lateDeliveryRate.toFixed(1)}%`,
        detail: 'Exceeds 10% SLA threshold in active filter scope.',
        target: 'delivery',
      });
    }
    return items;
  }, [analytics]);

  const renderActiveView = () => {
    // Explorer, Quality, KPI Dictionary, and Settings work even if analytical filters return 0 matching orders
    if (
      analytics.isEmpty &&
      activeNav !== 'explorer' &&
      activeNav !== 'quality' &&
      activeNav !== 'kpi-dictionary' &&
      activeNav !== 'settings'
    ) {
      return (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center max-w-xl mx-auto mt-8">
          <h2 className="text-base font-semibold text-slate-900">No Matching Orders in Active Scope</h2>
          <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
            The current combination of date range, state, category, seller, status, payment type, or search query returned 0 orders.
          </p>
          <button
            type="button"
            onClick={() => setFilters(INITIAL_FILTERS)}
            className="mt-4 px-4 py-2 text-xs font-medium text-white bg-[#1e3a5f] rounded-lg hover:bg-[#152a45]"
          >
            Reset All Filters
          </button>
        </div>
      );
    }

    switch (activeNav) {
      case 'overview':
        return <OverviewView analytics={analytics} filters={filters} onUpdateFilters={setFilters} />;
      case 'revenue':
        return <RevenueView analytics={analytics} />;
      case 'customers':
        return <CustomerIntelligenceView analytics={analytics} />;
      case 'products':
        return <ProductAnalyticsView analytics={analytics} />;
      case 'sellers':
        return <SellerAnalyticsView analytics={analytics} filters={filters} onUpdateFilters={setFilters} />;
      case 'delivery':
        return <DeliveryOperationsView analytics={analytics} />;
      case 'reviews':
        return <CustomerReviewsView analytics={analytics} />;
      case 'kpi-dictionary':
        return <KpiDictionaryView />;
      case 'explorer':
        return <DataExplorerView dataset={dataset} />;
      case 'quality':
        return <DataQualityView analytics={analytics} />;
      case 'reports':
        return <ReportsExportsView analytics={analytics} filters={filters} />;
      case 'settings':
        return (
          <SettingsView
            dataset={dataset}
            analytics={analytics}
            onOpenUploadWizard={() => setUploadWizardOpen(true)}
            onRestoreDemo={handleRestoreDemo}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation (252px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[252px] bg-[#0f2942] text-slate-100 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Sidebar Brand */}
        <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between">
          <div className="min-w-0">
            <div className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
              CommerceIQ
            </div>
            <div className="text-[11px] text-slate-300 truncate">
              Turn E-commerce Data Into Decisions
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="lg:hidden p-1 text-slate-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 text-[13px] font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-white/15 text-white'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Dataset Action */}
        <div className="p-4 border-t border-white/10 space-y-2.5">
          <div className="text-[11px] text-slate-300 leading-snug">
            <div>
              Mode:{' '}
              <span className="font-semibold text-white">
                {dataset.source === 'demo' ? 'Synthetic Demo' : 'Uploaded CSV'}
              </span>
            </div>
            <div className="text-slate-400 font-mono tabular-nums mt-0.5">
              DQ Score: {analytics.dataQuality.overallScore}/100
            </div>
          </div>
          <button
            type="button"
            onClick={() => setUploadWizardOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#0f2942] bg-white rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Olist CSVs</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Navigation Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          {/* Left: Mobile Trigger + Dataset Status */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setUploadWizardOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 text-xs text-slate-700 hover:text-slate-900 px-2.5 py-1.5 rounded-md border border-slate-200 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5 text-[#1e3a5f]" />
              <span>
                {dataset.source === 'demo' ? 'Synthetic Demo Data' : 'Uploaded Real Data'}
              </span>
            </button>
          </div>

          {/* Center: Global Date Range + Search */}
          <div className="flex items-center gap-2.5 flex-1 max-w-2xl justify-end sm:justify-center">
            <div className="hidden md:flex items-center gap-1.5 text-xs">
              <input
                type="date"
                aria-label="Start date"
                value={filters.dateStart}
                min={analytics.dateBounds.min}
                max={filters.dateEnd || analytics.dateBounds.max}
                onChange={(e) => setFilters({ ...filters, dateStart: e.target.value })}
                className="border border-slate-200 rounded-md px-2 py-1.5 text-xs text-slate-700 bg-white focus:outline-none focus:border-[#1e3a5f]"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                aria-label="End date"
                value={filters.dateEnd}
                min={filters.dateStart || analytics.dateBounds.min}
                max={analytics.dateBounds.max}
                onChange={(e) => setFilters({ ...filters, dateEnd: e.target.value })}
                className="border border-slate-200 rounded-md px-2 py-1.5 text-xs text-slate-700 bg-white focus:outline-none focus:border-[#1e3a5f]"
              />
            </div>

            <div className="relative flex-1 max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Search orders, states, categories, sellers"
                value={filters.searchQuery}
                onChange={(e) => setFilters({ ...filters, searchQuery: e.target.value })}
                placeholder="Search order, state, category..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md bg-white focus:outline-none focus:border-[#1e3a5f]"
              />
            </div>
          </div>

          {/* Right: AI Analyst + Notifications + Profile */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAiDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1e3a5f] rounded-md hover:bg-[#152a45] transition-colors whitespace-nowrap"
            >
              <Bot className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">AI Analyst</span>
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((v) => !v);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                className="relative p-2 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
              >
                <Bell className="w-4 h-4" />
                {alerts.length > 0 && (
                  <span className="absolute top-1 right-1 text-[10px] font-mono font-semibold text-amber-700">
                    {alerts.length}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 top-11 w-80 bg-white border border-slate-200 rounded-lg shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200 text-xs font-semibold text-slate-900">
                    Dataset & SLA Alerts ({alerts.length})
                  </div>
                  {alerts.length === 0 ? (
                    <div className="p-4 text-xs text-slate-500">
                      All data quality and delivery SLA checks are within normal thresholds.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {alerts.map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => {
                            setActiveNav(al.target);
                            setNotificationsOpen(false);
                          }}
                          className="w-full text-left px-4 py-2.5 hover:bg-slate-50"
                        >
                          <div className="text-xs font-medium text-slate-900">{al.title}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{al.detail}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* User Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotificationsOpen(false);
                }}
                aria-label="User profile"
                aria-expanded={profileOpen}
                className="flex items-center gap-2 p-1 rounded-full hover:bg-slate-100"
              >
                {!avatarFailed ? (
                  <img
                    src="/src/assets/images/avatar_executive_user_1797288023031.jpg"
                    alt="Lead Business Analyst"
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-7 h-7 rounded-full object-cover border border-slate-200"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-[#1e3a5f] text-white text-[11px] font-semibold flex items-center justify-center">
                    BI
                  </div>
                )}
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-11 w-56 bg-white border border-slate-200 rounded-lg shadow-lg z-40 p-3 text-xs space-y-2">
                  <div>
                    <div className="font-semibold text-slate-900">Lead BI Analyst</div>
                    <div className="text-slate-500">CommerceIQ Workspace</div>
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setUploadWizardOpen(true);
                        setProfileOpen(false);
                      }}
                      className="text-left px-2 py-1.5 rounded hover:bg-slate-100 text-slate-700"
                    >
                      Upload / Replace Dataset
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveNav('settings');
                        setProfileOpen(false);
                      }}
                      className="text-left px-2 py-1.5 rounded hover:bg-slate-100 text-slate-700"
                    >
                      Settings & Validation Tests
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Global Interactive Filter Bar */}
        <GlobalFilterBar
          filters={filters}
          onChange={setFilters}
          onReset={() => setFilters(INITIAL_FILTERS)}
          analytics={analytics}
        />

        {/* Clear Dataset Mode & Loaded Files Banner */}
        {dataset.source === 'demo' ? (
          <div className="bg-blue-50/70 border-b border-blue-200/80 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 no-print">
            <span>
              <strong>Synthetic Demo Mode:</strong> Displaying deterministic sample Olist-schema records ({dataset.orders.length.toLocaleString()} raw orders) because no CSV dataset has been uploaded yet.
            </span>
            <button
              type="button"
              onClick={() => setUploadWizardOpen(true)}
              className="font-medium text-[#1e3a5f] hover:underline whitespace-nowrap"
            >
              Upload Real Olist CSVs →
            </button>
          </div>
        ) : (
          <div className="bg-emerald-50/70 border-b border-emerald-200/80 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 no-print">
            <span>
              <strong>Uploaded Dataset Active:</strong>{' '}
              {Object.values(dataset.tableMeta).filter((m) => m && m.rowCount > 0).length} CSV table(s) loaded ·{' '}
              {dataset.orders.length.toLocaleString()} deduplicated orders ({Object.values(dataset.tableMeta)
                .filter((m) => m && m.rowCount > 0)
                .map((m) => `${m!.fileName}`)
                .slice(0, 4)
                .join(', ')}
              {Object.values(dataset.tableMeta).filter((m) => m && m.rowCount > 0).length > 4 ? '…' : ''})
            </span>
            <button
              type="button"
              onClick={() => setUploadWizardOpen(true)}
              className="font-medium text-[#1e3a5f] hover:underline whitespace-nowrap"
            >
              Manage / Replace CSVs →
            </button>
          </div>
        )}

        {/* Active View Viewport */}
        <main className="flex-1 p-5 sm:p-6 max-w-[1440px] w-full mx-auto">
          {renderActiveView()}
        </main>
      </div>

      {/* Dataset Upload Wizard Modal */}
      <UploadWizardModal
        isOpen={uploadWizardOpen}
        onClose={() => setUploadWizardOpen(false)}
        currentDataset={dataset}
        onApplyDataset={handleApplyDataset}
        onRestoreDemo={handleRestoreDemo}
      />

      {/* Optional Gemini AI Analyst Drawer */}
      <AiAnalystDrawer
        isOpen={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        analytics={analytics}
        filters={filters}
      />
    </div>
  );
}
