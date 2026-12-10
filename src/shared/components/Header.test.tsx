// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { Header } from './Header'

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: true,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Header mobile navigation', () => {
  it('opens the menu and closes it after navigating', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/']}>
        <Header />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: 'Open menu' }))
    const mobileNavigation = within(screen.getByRole('navigation', { name: 'Mobile primary' }))
    expect(screen.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true')

    await user.click(mobileNavigation.getByRole('link', { name: 'Learn' }))

    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('mobile-primary-navigation')).toHaveClass('hidden')
    expect(screen.getByRole('navigation', { name: 'Primary' }).querySelector('[aria-current="page"]'))
      .toHaveTextContent('Learn')
  })
})
