// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { Header } from './Header'

beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (media: string) => ({
      matches: false,
      media,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
    }),
  })
})

afterEach(cleanup)

describe('Header mobile navigation', () => {
  it('opens as a labeled disclosure and closes on Escape, returning focus to the toggle', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>,
    )

    const openButton = screen.getByRole('button', { name: 'Open navigation menu' })
    expect(openButton).toHaveAttribute('aria-expanded', 'false')
    await user.click(openButton)

    const closeButton = screen.getByRole('button', { name: 'Close navigation menu' })
    expect(closeButton).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('navigation', { name: 'Mobile primary' })).toBeVisible()

    await user.keyboard('{Escape}')

    expect(screen.getByRole('button', { name: 'Open navigation menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(openButton).toHaveFocus()
  })

  it('closes after selecting a mobile destination', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/history']}>
        <Header />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }))
    const mobileNav = screen.getByRole('navigation', { name: 'Mobile primary' })
    const learnLink = within(mobileNav).getByRole('link', { name: 'Learn' })
    await user.click(learnLink)

    expect(screen.getByRole('button', { name: 'Open navigation menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(learnLink).toHaveAttribute('aria-current', 'page')
  })
})
