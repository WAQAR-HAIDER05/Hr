import { useState } from 'react'
import {
  Alert,
  Button,
  ConfirmDialog,
  ErrorState,
  Modal,
  Popover,
  Spinner,
  SuccessState,
  Tooltip,
  useToast,
} from '../../../design-system'
import { ShowcasePanel, ShowcaseSection } from '../ui'

export function FeedbackSection() {
  const { toast } = useToast()
  const [modal, setModal] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [removed, setRemoved] = useState(false)
  const [alerts, setAlerts] = useState({ info: true, success: true, warning: true, danger: true })

  return (
    <ShowcaseSection
      id="feedback"
      eyebrow="Feedback"
      title="Alerts, dialogs, and status"
      description="Feedback stays quiet: a tinted surface, one icon, and a clear next step. Open the modal, confirmation, toast, tooltip, and popover from this section."
    >
      <ShowcasePanel title="Alerts">
        <div className="flex flex-col gap-3">
          {alerts.info ? <Alert tone="info" title="Review due" onDismiss={() => setAlerts((current) => ({ ...current, info: false }))}>Three records are waiting for a manager.</Alert> : null}
          {alerts.success ? <Alert tone="success" title="Payroll exported" onDismiss={() => setAlerts((current) => ({ ...current, success: false }))}>The file is ready to download.</Alert> : null}
          {alerts.warning ? <Alert tone="warning" title="Missing documents" onDismiss={() => setAlerts((current) => ({ ...current, warning: false }))}>Two people still need a signed policy.</Alert> : null}
          {alerts.danger ? <Alert tone="danger" title="Sync failed" onDismiss={() => setAlerts((current) => ({ ...current, danger: false }))}>The directory did not update. Try again.</Alert> : null}
        </div>
      </ShowcasePanel>
      <ShowcasePanel title="Toast, tooltip, and popover">
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={() => toast({ title: 'Saved', description: 'The draft is stored in this browser.', tone: 'success' })}>Show toast</Button>
          <Tooltip content="Shortcuts stay in the command palette.">
            <Button variant="outline">Hover for tooltip</Button>
          </Tooltip>
          <Popover
            title="Filter records"
            trigger={<Button variant="outline">Open popover</Button>}
          >
            Narrow the list by team, status, or owner. Popovers stay attached to the trigger.
          </Popover>
        </div>
      </ShowcasePanel>
      <ShowcasePanel title="Modal and confirmation">
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => setModal(true)}>Open modal</Button>
          <Button variant="danger" onClick={() => setConfirm(true)}>Delete record</Button>
        </div>
        {removed ? <p className="mt-4 text-sm text-secondary-dark">The sample record was removed.</p> : null}
        <Modal
          open={modal}
          onClose={() => setModal(false)}
          title="Share this view"
          description="Anyone with access to the workspace can open the shared link."
          footer={
            <>
              <Button variant="outline" onClick={() => setModal(false)}>Cancel</Button>
              <Button onClick={() => { setModal(false); toast({ title: 'Link copied', tone: 'success' }) }}>Copy link</Button>
            </>
          }
        >
          <p>Links expire after 14 days. You can revoke access from the record menu.</p>
        </Modal>
        <ConfirmDialog
          open={confirm}
          tone="danger"
          title="Delete this record?"
          description="This preview only updates the page. Nothing is sent to the server."
          confirmLabel="Delete"
          onClose={() => setConfirm(false)}
          onConfirm={() => {
            setConfirm(false)
            setRemoved(true)
            toast({ title: 'Record deleted', tone: 'danger' })
          }}
        />
      </ShowcasePanel>
      <div className="grid gap-6 lg:grid-cols-2">
        <ShowcasePanel title="Loading">
          <div className="flex items-center gap-4 text-primary">
            <Spinner size="sm" />
            <Spinner />
            <Spinner size="lg" />
            <Spinner size="xl" />
          </div>
        </ShowcasePanel>
        <SuccessState title="Import complete" description="128 people were added to the directory." action={<Button size="sm" variant="outline">View people</Button>} />
      </div>
      <ErrorState title="Could not load reports" description="Check the connection and try the report again." action={<Button size="sm">Retry</Button>} />
    </ShowcaseSection>
  )
}
