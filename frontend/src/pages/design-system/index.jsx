import { useEffect, useState } from 'react'
import { Command, Menu } from 'lucide-react'
import { Button, CommandPalette, IconButton } from '../../design-system'
import { AdvancedSection } from './sections/AdvancedSection'
import { ButtonsSection } from './sections/ButtonsSection'
import { CardsSection } from './sections/CardsSection'
import { DataSection } from './sections/DataSection'
import { FeedbackSection } from './sections/FeedbackSection'
import { FoundationsSection } from './sections/Foundations'
import { FormsSection } from './sections/FormsSection'
import { NavigationSection } from './sections/NavigationSection'
import { navItems } from './ui'

export default function DesignSystemPage() {
  const [active, setActive] = useState(navItems[0].id)
  const [menuOpen, setMenuOpen] = useState(false)
  const [palette, setPalette] = useState(false)

  useEffect(() => {
    const previous = document.title
    document.title = 'Design system · New HR'
    return () => {
      document.title = previous
    }
  }, [])

  useEffect(() => {
    const nodes = navItems.map((item) => document.getElementById(item.id)).filter(Boolean)
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (visible?.target?.id) setActive(visible.target.id)
      },
      { rootMargin: '-20% 0px -55% 0px', threshold: [0.1, 0.25, 0.5] },
    )
    nodes.forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [])

  const jump = (id) => {
    setMenuOpen(false)
    setPalette(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const renderSectionNav = (label) => (
    <nav className="flex flex-col gap-1" aria-label={label}>
      {navItems.map((item) => (
        <a
          key={item.id}
          href={`#${item.id}`}
          onClick={() => setMenuOpen(false)}
          aria-current={active === item.id ? 'location' : undefined}
          className={`rounded-lg px-3 py-2 text-sm font-medium ${active === item.id ? 'bg-primary-light text-primary-dark' : 'text-muted hover:bg-surface hover:text-foreground'}`}
        >
          {item.label}
        </a>
      ))}
    </nav>
  )

  return (
    <div className="min-h-screen bg-surface text-foreground">
      <header className="sticky top-0 z-[var(--ds-z-sticky)] border-b border-border bg-background/95 backdrop-blur">
        <div className="flex h-navbar items-center gap-3 px-4 lg:px-6">
          <IconButton label="Open section menu" icon={Menu} variant="ghost" className="lg:hidden" onClick={() => setMenuOpen(true)} />
          <a href="/" className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground">HR</span>
            <span className="text-sm font-semibold">Design system</span>
          </a>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="outline" size="sm" leadingIcon={Command} onClick={() => setPalette(true)}>
              <span className="hidden sm:inline">Search</span>
              <span className="text-muted">Ctrl K</span>
            </Button>
            <a href="/" className="hidden text-sm font-medium text-muted hover:text-foreground sm:inline">Back to app</a>
          </div>
        </div>
      </header>

      <div className="lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
        <aside className="sticky top-navbar hidden h-[calc(100vh-4rem)] overflow-y-auto border-r border-border bg-background p-4 lg:block">
          <p className="px-2 pb-2 text-xs font-semibold tracking-wider text-muted uppercase">Components</p>
          {renderSectionNav('Design system')}
        </aside>
        <main className="min-w-0 px-4 py-8 sm:px-6 lg:px-10 lg:py-12">
          <div className="mx-auto flex max-w-5xl flex-col gap-16">
          <header className="max-w-3xl">
            <p className="text-sm font-medium text-secondary-dark">Blue, emerald, and violet</p>
            <h1 className="mt-2 text-4xl font-semibold tracking-display text-foreground sm:text-5xl">A reusable interface kit</h1>
            <p className="mt-4 text-base leading-7 text-muted">
              Production components for CRM, ERP, LMS, school management, and admin dashboards. The page is white. Blue does the work, emerald confirms it, and violet highlights the exception.
            </p>
          </header>
          <FoundationsSection />
          <ButtonsSection />
          <FormsSection />
          <NavigationSection />
          <CardsSection />
          <DataSection />
          <FeedbackSection />
          <AdvancedSection />
        </div>
      </main>
      </div>

      {menuOpen ? (
        <>
          <button
            type="button"
            aria-label="Close section menu"
            className="fixed inset-0 z-[var(--ds-z-overlay)] bg-overlay lg:hidden"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 z-[var(--ds-z-modal)] w-72 overflow-y-auto border-r border-border bg-background p-4 lg:hidden">
            <p className="px-2 pb-2 text-xs font-semibold tracking-wider text-muted uppercase">Components</p>
            {renderSectionNav('Design system menu')}
          </aside>
        </>
      ) : null}

      <CommandPalette
        open={palette}
        onOpenChange={setPalette}
        enableShortcut
        placeholder="Jump to a component"
        commands={navItems.map((item) => ({
          id: item.id,
          label: item.label,
          group: 'On this page',
          onSelect: () => jump(item.id),
        }))}
      />
    </div>
  )
}
