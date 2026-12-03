import { useMemo, useState } from 'react'
import { FileText, Folder } from 'lucide-react'
import { SearchInput } from '../forms/TextInputs'
import { cn } from '../../utils/cn'
import { EmptyState } from '../data-display/EmptyState'

export const sampleLibrary = {
  folders: [
    { id: 'policies', name: 'Policies' },
    { id: 'people', name: 'People' },
    { id: 'courses', name: 'Courses' },
  ],
  files: [
    { id: 'leave', folderId: 'policies', name: 'Leave policy.pdf', meta: '240 KB' },
    { id: 'code', folderId: 'policies', name: 'Code of conduct.pdf', meta: '180 KB' },
    { id: 'directory', folderId: 'people', name: 'Staff directory.xlsx', meta: '96 KB' },
    { id: 'onboarding', folderId: 'people', name: 'Onboarding checklist.docx', meta: '42 KB' },
    { id: 'syllabus', folderId: 'courses', name: 'Term syllabus.pdf', meta: '310 KB' },
  ],
}

export function FileManager({ folders = sampleLibrary.folders, files = sampleLibrary.files }) {
  const [folderId, setFolderId] = useState(folders[0]?.id)
  const [query, setQuery] = useState('')

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return files.filter((file) => {
      const inFolder = file.folderId === folderId
      const matches = !needle || file.name.toLowerCase().includes(needle)
      return inFolder && matches
    })
  }, [files, folderId, query])

  return (
    <div className="grid overflow-hidden rounded-xl border border-border bg-background md:grid-cols-[13rem_minmax(0,1fr)]">
      <div className="border-b border-border p-3 md:border-r md:border-b-0">
        <p className="px-2 pb-2 text-xs font-semibold tracking-wide text-muted uppercase">Folders</p>
        <ul className="flex gap-1 overflow-x-auto md:flex-col">
          {folders.map((folder) => (
            <li key={folder.id}>
              <button
                type="button"
                onClick={() => setFolderId(folder.id)}
                className={cn(
                  'flex h-10 w-full items-center gap-2 rounded-lg px-2 text-sm font-medium whitespace-nowrap',
                  folder.id === folderId ? 'bg-primary-light text-primary-dark' : 'text-foreground hover:bg-surface',
                )}
              >
                <Folder className="size-4" aria-hidden="true" />
                {folder.name}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="p-3">
        <SearchInput label="Search files" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search this folder" />
        {visible.length === 0 ? (
          <EmptyState title="No files" description="This folder has no files that match your search." />
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {visible.map((file) => (
              <li key={file.id} className="flex items-center gap-3 py-3">
                <FileText className="size-4 text-accent" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-sm text-foreground">{file.name}</span>
                <span className="text-xs text-muted">{file.meta}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
