import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Navigate, useParams } from 'react-router-dom'
import { AppShell } from './AppShell'
import { Skeleton } from '@/components/ui'

const HomePage = lazy(() => import('@/features/home/HomePage'))
const NewWorkspacePage = lazy(() => import('@/features/home/NewWorkspacePage'))
const WorkspaceOverview = lazy(() => import('@/features/home/WorkspaceOverview'))
const CampaignsPage = lazy(() => import('@/features/campaigns/CampaignsPage'))
const DataHubPage = lazy(() => import('@/features/datahub/DataHubPage'))
const AnalyticsPage = lazy(() => import('@/features/analytics/AnalyticsPage'))
const ReportsPage = lazy(() => import('@/features/reports/ReportsPage'))
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'))
const ReportBuilderPage = lazy(() => import('@/features/reports/ReportBuilderPage'))
const InsightsPage = lazy(() => import('@/features/insights/InsightsPage'))
const MonitoringPage = lazy(() => import('@/features/monitoring/MonitoringPage'))

const page = (el: ReactNode) => <Suspense fallback={<div className="space-y-3"><Skeleton className="h-8 w-64" /><Skeleton className="h-40 w-full" /></div>}>{el}</Suspense>

function WsIndex() {
  const { slug } = useParams()
  return <Navigate to={`/w/${slug}/home`} replace />
}

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { path: '/', element: page(<HomePage />) },
      { path: '/workspaces/new', element: page(<NewWorkspacePage />) },
      { path: '/w/:slug', element: <WsIndex /> },
      { path: '/w/:slug/home', element: page(<WorkspaceOverview />) },
      { path: '/w/:slug/campaigns', element: page(<CampaignsPage />) },
      { path: '/w/:slug/datahub/*', element: page(<DataHubPage />) },
      { path: '/w/:slug/analytics/*', element: page(<AnalyticsPage />) },
      { path: '/w/:slug/reports', element: page(<ReportsPage />) },
      { path: '/w/:slug/reports/builder', element: page(<ReportBuilderPage />) },
      { path: '/w/:slug/insights', element: page(<InsightsPage />) },
      { path: '/w/:slug/monitoring', element: page(<MonitoringPage />) },
      { path: '/settings/*', element: page(<SettingsPage />) },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])
