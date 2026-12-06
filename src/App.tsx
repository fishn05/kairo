import { animated, useReducedMotion, useSpring } from '@react-spring/web'
import { type ReactNode, useEffect, useMemo, useRef } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AuthProvider, defaultAuthClient, useAuth } from './features/account/api'
import { SessionControl } from './features/account/components/SessionControl'
import { ForgotPasswordPage } from './features/account/ForgotPasswordPage'
import { ResetPasswordPage } from './features/account/ResetPasswordPage'
import { SignInPage } from './features/account/SignInPage'
import { SignUpPage } from './features/account/SignUpPage'
import type { AuthClient, PendingResumeAction } from './features/account/types'
import { ComparePage } from './features/compare/ComparePage'
import { HistoryPage } from './features/history/HistoryPage'
import { createSavedRunsHttpClient, createStubSavedRunsClient, type SavedRunsClient } from './features/history/api'
import { AlgorithmArticlePage } from './features/learn/AlgorithmArticlePage'
import { LearnPage } from './features/learn/LearnPage'
import { SimulatorPage } from './features/simulator/SimulatorPage'
import { PageShell } from './shared/components/PageShell'

function PageTransition({ animate, children }: { animate: boolean; children: ReactNode }) {
  const springReduced = useReducedMotion()
  const prefersReduced =
    springReduced ||
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  const style = useSpring({
    from: animate ? { opacity: 0 } : { opacity: 1 },
    to: { opacity: 1 },
    config: { duration: 150 },
    immediate: Boolean(prefersReduced) || !animate,
  })

  return <animated.div style={style}>{children}</animated.div>
}

function AppRoutes({ savedRunsClient, requireRecoveryLink }: { savedRunsClient: SavedRunsClient; requireRecoveryLink: boolean }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const recoveryParams = new URLSearchParams(location.hash.slice(1))
  const accessToken = recoveryParams.get('access_token')
  const refreshToken = recoveryParams.get('refresh_token')
  const recoverySession = recoveryParams.get('type') === 'recovery' && accessToken && refreshToken
    ? { accessToken, refreshToken }
    : undefined
  const prevPathRef = useRef<string | null>(null)
  const prevUserIdRef = useRef<string | undefined>(user?.id)

  const hasPrevious = prevPathRef.current !== null && prevPathRef.current !== location.pathname

  useEffect(() => {
    prevPathRef.current = location.pathname
  }, [location.pathname])

  useEffect(() => {
    if (prevUserIdRef.current !== user?.id) {
      prevUserIdRef.current = user?.id
      savedRunsClient.clearCache?.()
    }
  }, [user?.id, savedRunsClient])

  function resumeAfterSignIn(action: PendingResumeAction | null) {
    if (action?.onResume) return
    navigate(action?.type === 'open-history' ? '/history' : '/')
  }

  return (
    <PageShell sessionControl={<SessionControl onSignInClick={() => navigate('/sign-in')} />}>
      <PageTransition key={location.pathname} animate={hasPrevious}>
        <Routes location={location}>
        <Route path="/" element={<SimulatorPage savedRunsClient={savedRunsClient} />} />
        <Route path="/compare" element={<ComparePage />} />
        <Route path="/learn" element={<LearnPage />} />
        <Route path="/learn/:algorithm" element={<AlgorithmArticlePage />} />
        <Route
          path="/history"
          element={
            <HistoryPage
              key={user?.id ?? 'guest'}
              client={savedRunsClient}
              onSignIn={() => navigate('/sign-in')}
              onOpenSnapshot={(savedRun) => navigate('/', { state: { savedRun, savedRunOwner: user?.id } })}
            />
          }
        />
        <Route
          path="/sign-in"
          element={
            <SignInPage
              onSuccess={resumeAfterSignIn}
              onCancel={() => navigate('/')}
              onForgotPassword={() => navigate('/forgot-password')}
              onCreateAccount={() => navigate('/sign-up')}
            />
          }
        />
        <Route
          path="/sign-up"
          element={
            <SignUpPage
              onSuccess={resumeAfterSignIn}
              onCancel={() => navigate('/')}
              onSignIn={() => navigate('/sign-in')}
            />
          }
        />
        <Route
          path="/forgot-password"
          element={
            <ForgotPasswordPage
              onBackToSignIn={() => navigate('/sign-in')}
              onOpenReset={requireRecoveryLink ? undefined : () => navigate('/reset-password')}
            />
          }
        />
        <Route
          path="/reset-password"
          element={
            <ResetPasswordPage
              recoverySession={recoverySession}
              missingLink={requireRecoveryLink && !recoverySession}
              onRequestLink={() => navigate('/forgot-password', { replace: true })}
              onSuccess={() => navigate('/sign-in', { replace: true })}
              onCancel={() => navigate('/sign-in', { replace: true })}
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </PageTransition>
    </PageShell>
  )
}

export default function App({ authClient = defaultAuthClient }: { authClient?: AuthClient }) {
  const savedRunsClient = useMemo(() => {
    const getAccessToken = authClient.getAccessToken?.bind(authClient)
    return getAccessToken
      ? createSavedRunsHttpClient(getAccessToken)
      : createStubSavedRunsClient(undefined, async () => (await authClient.getSession())?.id ?? null)
  }, [authClient])

  return (
    <BrowserRouter>
      <AuthProvider client={authClient}>
        <AppRoutes savedRunsClient={savedRunsClient} requireRecoveryLink={Boolean(authClient.getAccessToken)} />
      </AuthProvider>
    </BrowserRouter>
  )
}
