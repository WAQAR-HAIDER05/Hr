import { useState } from 'react'
import { Copy, Pencil, Trash2 } from 'lucide-react'
import {
  Breadcrumbs,
  Button,
  DropdownMenu,
  MobileNav,
  Pagination,
  Sidebar,
  Tabs,
  TopNavbar,
} from '../../../design-system'
import { ShowcasePanel, ShowcaseSection } from '../ui'

export function NavigationSection() {
  const [active, setActive] = useState('dashboard')
  const [collapsed, setCollapsed] = useState(false)
  const [page, setPage] = useState(3)

  return (
    <ShowcaseSection
      id="navigation"
      eyebrow="Navigation"
      title="Wayfinding"
      description="Sidebar, collapsible sidebar, top bar, mobile drawer, breadcrumbs, tabs, menus, and pagination. The shell below is a contained preview, not the page chrome."
    >
      <ShowcasePanel title="Sidebar, collapsible sidebar, and top navbar" className="p-0">
        <div className="flex h-[32rem] overflow-hidden bg-surface">
          <div className="hidden h-full sm:block">
            <Sidebar
              className="h-full"
              activeId={active}
              onSelect={setActive}
              collapsed={collapsed}
              onCollapsedChange={setCollapsed}
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <TopNavbar title="Dashboard" subtitle={`Section: ${active}`} onMenu={() => setCollapsed((value) => !value)} />
            <div className="p-4 text-sm leading-6 text-muted sm:p-6">
              Choose a sidebar item, or collapse the rail from the sidebar footer or the menu icon. The phone frame below is the mobile navigation.
            </div>
          </div>
        </div>
      </ShowcasePanel>
      <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <ShowcasePanel title="Mobile navigation" className="p-0">
          <MobileNav contained activeId={active} onSelect={setActive} title="New HR">
            <div className="p-4 text-sm leading-6 text-muted">Open the menu to switch sections inside this phone frame.</div>
          </MobileNav>
        </ShowcasePanel>
        <div className="flex flex-col gap-6">
          <ShowcasePanel title="Breadcrumbs">
            <Breadcrumbs
              items={[
                { label: 'Home', href: '/' },
                { label: 'People', href: '/design-system#navigation' },
                { label: 'Amina Rahman' },
              ]}
            />
          </ShowcasePanel>
          <ShowcasePanel title="Tabs">
            <Tabs
              tabs={[
                { id: 'overview', label: 'Overview', content: 'Summary of the current workspace, owners, and open tasks.' },
                { id: 'activity', label: 'Activity', content: 'Recent changes, comments, and approvals appear here.' },
                { id: 'files', label: 'Files', content: 'Policies, contracts, and course materials for this record.' },
              ]}
            />
          </ShowcasePanel>
          <ShowcasePanel title="Dropdown and pagination">
            <div className="flex flex-col gap-6">
              <DropdownMenu
                trigger={<Button variant="outline">Record actions</Button>}
                items={[
                  { id: 'edit', label: 'Edit', icon: Pencil, onSelect: () => {} },
                  { id: 'copy', label: 'Duplicate', icon: Copy, onSelect: () => {} },
                  { type: 'separator' },
                  { id: 'delete', label: 'Delete', icon: Trash2, tone: 'danger', onSelect: () => {} },
                ]}
              />
              <Pagination page={page} pageCount={12} onPageChange={setPage} />
            </div>
          </ShowcasePanel>
        </div>
      </div>
    </ShowcaseSection>
  )
}
