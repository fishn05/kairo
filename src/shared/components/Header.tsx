import { animated, useReducedMotion, useSpring } from '@react-spring/web'
import { Menu, X } from 'lucide-react'
import { type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, useInRouterContext, useLocation } from 'react-router-dom'

export interface HeaderProps {
  sessionControl?: ReactNode
  currentPath?: string
}

const navItems = [
  { to: '/', label: 'Simulator' },
  { to: '/learn', label: 'Learn' },
  { to: '/history', label: 'History' },
] as const

function isDestinationActive(pathname: string, to: string): boolean {
  if (to === '/') {
    return pathname === '/' || pathname === '/compare'
  }
  return pathname === to || pathname.startsWith(`${to}/`)
}

function FoldedPageMark() {
  return (
    <svg
      width="18"
      height="20"
      viewBox="0 0 18 20"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0 text-ink"
    >
      <path
        d="M2 1.5H11.5L16 6V18.5H2V1.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="miter"
      />
      <path
        d="M11.5 1.5V6H16"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="miter"
      />
    </svg>
  )
}

function RouterHeader({ sessionControl }: { sessionControl?: ReactNode }) {
  const { pathname } = useLocation()
  return <HeaderContent pathname={pathname} sessionControl={sessionControl} useRouterLinks />
}

function HeaderContent({
  pathname,
  sessionControl,
  useRouterLinks,
}: {
  pathname: string
  sessionControl?: ReactNode
  useRouterLinks: boolean
}) {
  const mobileMenuId = useId()
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null)
  const navRefs = useRef<Record<string, HTMLAnchorElement | null>>({})
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [indicator, setIndicator] = useState<{ left: number; width: number; visible: boolean }>({
    left: 0,
    width: 0,
    visible: false,
  })
  const hasMeasuredRef = useRef(false)

  const activeItem = navItems.find(({ to }) => isDestinationActive(pathname, to))

  const measure = useCallback(() => {
    if (!activeItem) {
      setIndicator((prev) => ({ ...prev, visible: false }))
      return
    }
    const el = navRefs.current[activeItem.to]
    if (!el) return
    setIndicator({ left: el.offsetLeft, width: el.offsetWidth, visible: true })
  }, [activeItem])

  useLayoutEffect(() => {
    measure()
    hasMeasuredRef.current = true
  }, [measure])

  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure])

  useEffect(() => {
    setMobileMenuOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!mobileMenuOpen) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      setMobileMenuOpen(false)
      mobileMenuButtonRef.current?.focus()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mobileMenuOpen])

  const springReduced = useReducedMotion()
  const prefersReduced =
    springReduced ||
    (typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  const indicatorSpring = useSpring({
    left: indicator.left,
    width: indicator.width,
    opacity: indicator.visible ? 1 : 0,
    config: { tension: 380, friction: 34 },
    immediate: Boolean(prefersReduced) || !hasMeasuredRef.current,
  })

  const navClass = (active: boolean) =>
    `relative z-10 inline-flex h-10 items-center border px-3.5 text-[15px] transition-colors ${
      active
        ? 'border-transparent font-bold text-ink'
        : 'border-transparent text-muted hover:text-ink'
    }`
  const mobileNavClass = (active: boolean) =>
    `flex min-h-11 items-center border px-3.5 text-[15px] ${
      active
        ? 'border-line bg-paper-selected font-bold text-ink'
        : 'border-transparent text-muted hover:bg-paper-selected hover:text-ink'
    }`

  return (
    <header className="border-b border-line bg-paper/75 backdrop-blur-[1px]">
      <div className="relative mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-10">
        <div className="flex flex-wrap items-center gap-6">
          {useRouterLinks ? (
            <NavLink to="/" className="inline-flex items-center gap-2.5 text-ink hover:opacity-80">
              <FoldedPageMark />
              <span className="text-2xl leading-none font-bold tracking-tight lowercase">kairo</span>
            </NavLink>
          ) : (
            <a href="/" className="inline-flex items-center gap-2.5 text-ink hover:opacity-80">
              <FoldedPageMark />
              <span className="text-2xl leading-none font-bold tracking-tight lowercase">kairo</span>
            </a>
          )}

          <nav aria-label="Primary" className="relative hidden items-center gap-1.5 sm:flex">
            <animated.span
              aria-hidden="true"
              style={indicatorSpring}
              className="pointer-events-none absolute top-0 bottom-0 z-0 border border-line bg-paper-selected"
            />
            {navItems.map(({ to, label }) => {
              const active = isDestinationActive(pathname, to)
              return useRouterLinks ? (
                <NavLink
                  key={to}
                  ref={(node) => {
                    navRefs.current[to] = node
                  }}
                  to={to}
                  aria-current={active ? 'page' : undefined}
                  className={navClass(active)}
                >
                  {label}
                </NavLink>
              ) : (
                <a
                  key={to}
                  ref={(node) => {
                    navRefs.current[to] = node
                  }}
                  href={to}
                  aria-current={active ? 'page' : undefined}
                  className={navClass(active)}
                >
                  {label}
                </a>
              )
            })}
          </nav>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {sessionControl && <div className="flex items-center gap-2">{sessionControl}</div>}
          <button
            ref={mobileMenuButtonRef}
            type="button"
            className="inline-flex h-10 items-center gap-2 border border-line bg-paper-field px-3 text-sm font-bold text-ink hover:bg-paper-selected sm:hidden"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            aria-controls={mobileMenuId}
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            {mobileMenuOpen ? <X size={16} aria-hidden="true" /> : <Menu size={16} aria-hidden="true" />}
            <span>{mobileMenuOpen ? 'Close' : 'Menu'}</span>
          </button>
        </div>

        <nav
          id={mobileMenuId}
          aria-label="Mobile primary"
          hidden={!mobileMenuOpen}
          className={`absolute top-full right-4 z-50 flex w-64 max-w-[calc(100vw-2rem)] flex-col border border-line bg-paper p-2 shadow-lg sm:hidden ${
            mobileMenuOpen ? '' : 'hidden'
          }`}
        >
          {navItems.map(({ to, label }) => {
            const active = isDestinationActive(pathname, to)
            return useRouterLinks ? (
              <NavLink
                key={to}
                to={to}
                aria-current={active ? 'page' : undefined}
                className={mobileNavClass(active)}
                onClick={() => setMobileMenuOpen(false)}
              >
                {label}
              </NavLink>
            ) : (
              <a
                key={to}
                href={to}
                aria-current={active ? 'page' : undefined}
                className={mobileNavClass(active)}
                onClick={() => setMobileMenuOpen(false)}
              >
                {label}
              </a>
            )
          })}
        </nav>
      </div>
    </header>
  )
}

export function Header({ sessionControl, currentPath }: HeaderProps) {
  const inRouter = useInRouterContext()

  if (inRouter) {
    return <RouterHeader sessionControl={sessionControl} />
  }

  const fallbackPath =
    currentPath ?? (typeof window !== 'undefined' ? window.location.pathname : '/')

  return <HeaderContent pathname={fallbackPath} sessionControl={sessionControl} useRouterLinks={false} />
}
