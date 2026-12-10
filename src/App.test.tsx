// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { createStubAuthClient } from './features/account/api'
import type { AuthClient } from './features/account/types'
import { SAMPLE_SAVED_RUNS, toSavedRunSummary } from './features/history/api'
import { SRTF_FIXTURE } from './shared/fixtures/simulation-fixtures'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function renderWithAuth(path: string, overrides: Partial<AuthClient> = {}) {
  window.history.replaceState(null, '', path)
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: true,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })))
  const auth = createStubAuthClient()
  return render(<App authClient={{
    ...auth,
    async getAccessToken() {
      return (await auth.getSession()) ? 'verified-by-test-api' : null
    },
    ...overrides,
  }} />)
}

async function signIn(user: ReturnType<typeof userEvent.setup>) {
  const form = within(await screen.findByRole('region', { name: 'Sign in' }))
  await user.type(form.getByLabelText('Email address'), 'student@example.com')
  await user.type(form.getByLabelText('Password', { exact: true }), 'test-password')
  await user.click(form.getByRole('button', { name: 'Sign in' }))
}

describe('account actions with the saved-run API client', () => {
  it('resumes the original run after sign-in and retries a failed save with the same key', async () => {
    const user = userEvent.setup()
    const saveAttempts: Array<{ key: string | null; request: unknown }> = []
    vi.stubGlobal('fetch', vi.fn(async (path: string, init: RequestInit) => {
      expect(path).toBe('/api/runs')
      expect(init.method).toBe('POST')
      const headers = new Headers(init.headers)
      expect(headers.get('Authorization')).toBe('Bearer verified-by-test-api')
      saveAttempts.push({ key: headers.get('Idempotency-Key'), request: JSON.parse(String(init.body)) })
      return saveAttempts.length === 1
        ? Response.json({ message: 'Save failed. Try again.' }, { status: 500 })
        : Response.json(SAMPLE_SAVED_RUNS[0], { status: 201 })
    }))
    renderWithAuth('/')
    await user.click(screen.getByRole('button', { name: 'Run simulation' }))
    await user.click(await screen.findByRole('button', { name: 'Skip to end' }))
    await user.click(screen.getByRole('combobox', { name: 'Algorithm' }))
    await user.click(screen.getByRole('option', { name: /First-Come, First-Served/i }))
    await user.click(screen.getByRole('button', { name: 'Save run' }))
    await signIn(user)

    expect(await screen.findByText('Save failed. Try again.')).toBeInTheDocument()
    expect(screen.getByTestId('avg-turnaround')).toHaveTextContent('5.25')
    expect(saveAttempts).toEqual([{ key: expect.any(String), request: SRTF_FIXTURE.request }])
    await user.click(screen.getByRole('button', { name: 'Save run' }))
    expect(await screen.findByText('Run saved to history.')).toBeInTheDocument()
    expect(saveAttempts).toEqual([saveAttempts[0], saveAttempts[0]])
  })

  it('returns to History after sign-in and reopens the API snapshot without simulating again', async () => {
    const user = userEvent.setup()
    const snapshot = SAMPLE_SAVED_RUNS[1]
    const paths: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (path: string, init: RequestInit) => {
      expect(new Headers(init.headers).get('Authorization')).toBe('Bearer verified-by-test-api')
      paths.push(path)
      if (path === '/api/runs') return Response.json({ runs: [toSavedRunSummary(snapshot)] })
      expect(path).toBe(`/api/runs/${snapshot.runId}`)
      return Response.json(snapshot)
    }))
    renderWithAuth('/history')
    const guestHint = await screen.findByText('Sign in to view your saved runs.')
    await user.click(within(guestHint.closest('section')!).getByRole('button', { name: 'Sign in' }))
    await signIn(user)

    await user.click(await screen.findByRole('button', { name: 'Open in simulator' }))
    expect(await screen.findByTestId('avg-turnaround')).toHaveTextContent('5.75')
    expect(screen.getByRole('combobox', { name: 'Algorithm' })).toHaveAttribute('data-value', 'fcfs')
    expect(paths).toEqual(['/api/runs', `/api/runs/${snapshot.runId}`])
    const navigation = within(screen.getByRole('navigation', { name: 'Primary' }))
    expect(navigation.getByRole('link', { name: 'Simulator' })).toHaveAttribute('aria-current', 'page')
    expect(navigation.getByRole('link', { name: 'Learn' })).toBeVisible()
    expect(navigation.getByRole('link', { name: 'History' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByText('No run yet')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Algorithm' })).toHaveAttribute('data-value', 'srtf')
  })

  it('tells users to confirm their email when signup returns no session', async () => {
    const user = userEvent.setup()
    renderWithAuth('/sign-up', { signUp: vi.fn(async () => null) })
    const form = within(screen.getByRole('region', { name: 'Create account' }))
    const email = form.getByLabelText('Email address')
    await waitFor(() => expect(email).toBeEnabled())
    await user.type(email, 'student@example.com')
    await user.type(form.getByLabelText('Password', { exact: true }), 'test-password')
    await user.type(form.getByLabelText('Confirm password', { exact: true }), 'test-password')
    await user.click(form.getByRole('button', { name: 'Create account' }))
    expect(await form.findByText('Check your email for a confirmation link, then sign in.')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/sign-up')
  })

  it('requires a recovery link and submits the session from the email URL fragment', async () => {
    const user = userEvent.setup()
    const resetPassword = vi.fn(async () => undefined)
    const withoutLink = renderWithAuth('/reset-password#access_token=test-access&refresh_token=test-refresh&type=signup', { resetPassword })
    expect(screen.getByText('Open the password reset link from your email.')).toBeInTheDocument()
    withoutLink.unmount()

    renderWithAuth('/reset-password#access_token=test-access&refresh_token=test-refresh&type=recovery', { resetPassword })
    await user.type(screen.getByLabelText('New password', { exact: true }), 'new-password')
    await user.type(screen.getByLabelText('Confirm new password', { exact: true }), 'new-password')
    await user.click(screen.getByRole('button', { name: 'Set a new password' }))
    expect(await screen.findByText('Password updated.')).toBeInTheDocument()
    expect(resetPassword).toHaveBeenCalledExactlyOnceWith({
      recoverySession: { accessToken: 'test-access', refreshToken: 'test-refresh' },
      password: 'new-password',
    })
  })
})

it('opens Learn from the guest header, switches the example, and returns from an article', async () => {
  const user = userEvent.setup()
  renderWithAuth('/')
  const navigation = within(screen.getByRole('navigation', { name: 'Primary' }))
  await user.click(navigation.getByRole('link', { name: 'Learn' }))
  expect(navigation.getByRole('link', { name: 'Learn' })).toHaveAttribute('aria-current', 'page')
  const workload = () => screen.getByRole('table', { name: 'Worked example workload' }).textContent
  const originalWorkload = workload()
  expect(screen.getByLabelText('P1 0–7')).toBeInTheDocument()

  await user.selectOptions(screen.getByLabelText('Algorithm'), 'srtf')
  expect(workload()).toBe(originalWorkload)
  expect(screen.getByLabelText('P1 0–1')).toBeInTheDocument()
  expect(screen.getByLabelText('P2 1–2')).toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: 'Round Robin' }))

  expect(screen.getByRole('heading', { name: 'Round Robin', level: 1 })).toBeVisible()
  expect(navigation.getByRole('link', { name: 'Learn' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByText('Time quantum of 2 units')).toBeVisible()
  await user.click(screen.getByRole('link', { name: 'Back to Learn' }))
  expect(screen.getByLabelText('Algorithm')).toHaveValue('srtf')
})
