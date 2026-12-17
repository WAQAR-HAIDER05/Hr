import { Alert, DatePicker, Input, Select } from '../../design-system'
import { api, openAuthenticatedFile } from '../../lib/api'
import { countryOptions } from '../../lib/countries'
import { parseISODate } from '../../lib/attendance'
import {
  buildFamilyMedicalRows,
  COVER_OPTIONS,
  CUSTODY_FIELDS,
  CUSTODY_OPTIONS,
  DEGREE_OPTIONS,
  DOC_FIELD_LABELS,
  LIFE_CLASS_OPTIONS,
  MED_CLASS_OPTIONS,
  RELIGION_OPTIONS,
  socialSecurityCalc,
  YES_NO_OPTIONS,
} from './employeeProfileExtras'

function asDate(value) {
  if (!value) return null
  if (value instanceof Date) return value
  return parseISODate(String(value))
}

function LockFields({ locked, children, className = '' }) {
  return (
    <fieldset disabled={locked} className={`m-0 min-w-0 border-0 p-0 ${className}`.trim()}>
      {children}
    </fieldset>
  )
}

function DocFileField({
  label,
  saved,
  pendingFile,
  busy,
  onPick,
  onClear,
  onView,
  readOnly = false,
}) {
  const displayName = pendingFile?.name || saved?.name || ''
  const canView = Boolean(saved?.url) && !pendingFile

  return (
    <div className="rounded-lg border border-border px-3 py-3">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {!readOnly ? (
          <label className="inline-flex cursor-pointer items-center rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-surface">
            {busy ? 'Uploading…' : displayName ? 'Replace file' : 'Choose file'}
            <input
              type="file"
              accept=".pdf,image/*,.png,.jpg,.jpeg,.webp,.gif"
              className="hidden"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) onPick(file)
                event.target.value = ''
              }}
            />
          </label>
        ) : null}
        {displayName ? (
          <>
            <span className="text-xs text-muted">
              {displayName}
              {pendingFile ? ' · pending save' : ''}
            </span>
            {canView ? (
              <button type="button" className="text-xs text-primary" onClick={onView} disabled={busy}>
                View
              </button>
            ) : null}
            {!readOnly ? (
              <button type="button" className="text-xs text-danger" onClick={onClear} disabled={busy}>
                Remove
              </button>
            ) : null}
          </>
        ) : (
          <span className="text-xs text-muted">No file selected</span>
        )}
      </div>
      {!readOnly ? <p className="mt-1 text-xs text-muted">PDF or image · max 8 MB</p> : null}
    </div>
  )
}

export function EmployeeProfileExtraSections({
  section,
  form,
  setForm,
  update,
  clearErrors,
  errFor,
  employeeId,
  pendingDocs,
  setPendingDocs,
  onDocumentsUpdated,
  setDocError,
  readOnly = false,
}) {
  const nationalityOptions = countryOptions()
  const familyRows = buildFamilyMedicalRows(form)
  const ss = socialSecurityCalc(form)
  const isExpat = form.employeeType === 'expat'

  async function handleDocPick(slot, file) {
    if (readOnly) return
    clearErrors()
    if (setDocError) setDocError('')
    if (employeeId) {
      setPendingDocs((current) => ({ ...current, [slot]: null }))
      try {
        const body = new FormData()
        body.append('file', file)
        const data = await api(`/api/employees/${employeeId}/documents/${slot}`, { method: 'POST', body })
        if (onDocumentsUpdated) onDocumentsUpdated(data.employee)
      } catch (err) {
        if (setDocError) setDocError(err.message || 'Upload failed')
      }
      return
    }
    setPendingDocs((current) => ({ ...current, [slot]: file }))
  }

  async function handleDocClear(slot) {
    if (readOnly) return
    clearErrors()
    if (setDocError) setDocError('')
    setPendingDocs((current) => ({ ...current, [slot]: null }))
    if (employeeId && form.documents?.[slot]?.url) {
      try {
        const data = await api(`/api/employees/${employeeId}/documents/${slot}`, { method: 'DELETE' })
        if (onDocumentsUpdated) onDocumentsUpdated(data.employee)
      } catch (err) {
        if (setDocError) setDocError(err.message || 'Could not remove document')
      }
      return
    }
    setForm((current) => ({
      ...current,
      documents: { ...current.documents, [slot]: null },
    }))
  }

  function setCustody(key, value) {
    clearErrors()
    setForm((current) => ({
      ...current,
      custodies: { ...current.custodies, [key]: value },
    }))
  }

  function setFamilyMedical(key, patch) {
    clearErrors()
    setForm((current) => {
      const rows = buildFamilyMedicalRows(current)
      const next = rows.map((row) => (row.key === key ? { ...row, ...patch } : row))
      return { ...current, familyMedical: next }
    })
  }

  if (section === 'contact') {
    return (
      <LockFields locked={readOnly} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Mobile number" value={form.mobileNumber} onChange={update('mobileNumber')} />
          <Input label="Emergency contact number" value={form.emergencyNumber} onChange={update('emergencyNumber')} />
          <Input
            label="Emergency number belongs to"
            value={form.emergencyBelongsTo}
            onChange={update('emergencyBelongsTo')}
          />
          <Input label="Address" value={form.address} onChange={update('address')} />
          <Input label="City" value={form.city} onChange={update('city')} />
          <Input label="Area" value={form.area} onChange={update('area')} />
          <Input label="Street" value={form.street} onChange={update('street')} />
          <Input label="Building" value={form.building} onChange={update('building')} />
          <Input label="Apartment" value={form.apartment} onChange={update('apartment')} />
          <Input label="Postal code" value={form.postalCode} onChange={update('postalCode')} />
          <Input label="P.O. Box" value={form.poBox} onChange={update('poBox')} />
        </div>
        <p className="text-xs text-muted">Place of birth is on Personal Information.</p>
      </LockFields>
    )
  }

  if (section === 'government') {
    return (
      <LockFields locked={readOnly} className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Mother first name (Arabic)"
          dir="rtl"
          value={form.motherFirstName}
          onChange={update('motherFirstName')}
        />
        <Input
          label="Mother family name (Arabic)"
          dir="rtl"
          value={form.motherFamilyName}
          onChange={update('motherFamilyName')}
        />
        <Input
          label="No criminal record number"
          value={form.noCriminalRecordNumber}
          onChange={update('noCriminalRecordNumber')}
        />
        <DatePicker
          label="No criminal record date"
          value={asDate(form.noCriminalRecordDate)}
          onChange={(value) => {
            clearErrors()
            setForm((current) => ({
              ...current,
              noCriminalRecordDate: value,
            }))
          }}
        />
        <Select
          label="Religion"
          value={form.religion}
          onChange={(value) => setForm((current) => ({ ...current, religion: value }))}
          options={RELIGION_OPTIONS}
          placeholder="Select"
        />
        <Input label="National ID" value={form.nationalId} onChange={update('nationalId')} />
        <Input label="Passport number" value={form.passportNumber} onChange={update('passportNumber')} />
        <DatePicker
          label="Passport issue date"
          value={asDate(form.passportIssueDate)}
          onChange={(value) => {
            clearErrors()
            setForm((current) => ({ ...current, passportIssueDate: value }))
          }}
        />
        <DatePicker
          label="Passport expiry date"
          value={asDate(form.passportExpiryDate)}
          onChange={(value) => {
            clearErrors()
            setForm((current) => ({ ...current, passportExpiryDate: value }))
          }}
        />
        <Input
          label="Social security number"
          value={form.socialSecurityNumber}
          onChange={update('socialSecurityNumber')}
          hint="Used on Social Security & Tax"
        />
        <Input
          label="Tax number"
          value={form.taxNumber}
          onChange={update('taxNumber')}
          hint="Used on Social Security & Tax"
        />
        <Input
          label="Ministry of Labor number"
          value={form.ministryOfLaborNumber}
          onChange={update('ministryOfLaborNumber')}
        />
      </LockFields>
    )
  }

  if (section === 'education') {
    return (
      <LockFields locked={readOnly} className="grid gap-3 sm:grid-cols-2">
        <Select
          label="Degree"
          value={form.degree}
          onChange={(value) => setForm((current) => ({ ...current, degree: value }))}
          options={DEGREE_OPTIONS}
          placeholder="Select degree"
        />
        <Input label="Institute name" value={form.instituteName} onChange={update('instituteName')} />
        <Select
          label="Country"
          value={form.educationCountry}
          onChange={(value) => setForm((current) => ({ ...current, educationCountry: value }))}
          options={nationalityOptions}
          placeholder="Select country"
        />
        <Input label="Graduation year" value={form.graduationYear} onChange={update('graduationYear')} />
        <Input label="Specialization" value={form.specialization} onChange={update('specialization')} />
      </LockFields>
    )
  }

  if (section === 'bank') {
    return (
      <LockFields locked={readOnly} className="grid gap-3 sm:grid-cols-2">
        <Input label="Bank" value={form.bankName} onChange={update('bankName')} />
        <Input label="Branch" value={form.bankBranch} onChange={update('bankBranch')} />
        <Input label="IBAN" value={form.iban} onChange={update('iban')} />
        <Input label="Account number" value={form.accountNumber} onChange={update('accountNumber')} />
      </LockFields>
    )
  }

  if (section === 'custodies') {
    return (
      <LockFields locked={readOnly} className="grid gap-3 sm:grid-cols-2">
        {CUSTODY_FIELDS.map((item) => (
          <Select
            key={item.key}
            label={item.label}
            value={form.custodies?.[item.key] || 'not_assigned'}
            onChange={(value) => setCustody(item.key, value)}
            options={CUSTODY_OPTIONS}
          />
        ))}
      </LockFields>
    )
  }

  if (section === 'insurance') {
    return (
      <LockFields locked={readOnly} className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div data-field="lifeInsuranceCovered">
            <Select
              label="Life insurance covered"
              value={form.lifeInsuranceCovered}
              onChange={(value) => {
                clearErrors()
                setForm((current) => ({
                  ...current,
                  lifeInsuranceCovered: value,
                  lifeInsuranceClass: value === 'yes' ? current.lifeInsuranceClass : '',
                }))
              }}
              options={YES_NO_OPTIONS}
              placeholder="Select"
              error={errFor('lifeInsuranceCovered')}
            />
          </div>
          {form.lifeInsuranceCovered === 'yes' ? (
            <div data-field="lifeInsuranceClass">
              <Select
                label="Life insurance class"
                value={form.lifeInsuranceClass}
                onChange={(value) => {
                  clearErrors()
                  setForm((current) => ({ ...current, lifeInsuranceClass: value }))
                }}
                options={LIFE_CLASS_OPTIONS}
                placeholder="Select class"
                error={errFor('lifeInsuranceClass')}
              />
            </div>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div data-field="medicalInsuranceCovered">
            <Select
              label="Employee medical insurance"
              value={form.medicalInsuranceCovered}
              onChange={(value) => {
                clearErrors()
                setForm((current) => ({
                  ...current,
                  medicalInsuranceCovered: value,
                  medicalInsuranceClass: value === 'yes' ? current.medicalInsuranceClass : '',
                  medicalCompanyCoverage: value === 'yes' ? current.medicalCompanyCoverage : '',
                }))
              }}
              options={YES_NO_OPTIONS}
              placeholder="Select"
              error={errFor('medicalInsuranceCovered')}
            />
          </div>
          {form.medicalInsuranceCovered === 'yes' ? (
            <>
              <div data-field="medicalInsuranceClass">
                <Select
                  label="Medical insurance class"
                  value={form.medicalInsuranceClass}
                  onChange={(value) => {
                    clearErrors()
                    setForm((current) => ({ ...current, medicalInsuranceClass: value }))
                  }}
                  options={MED_CLASS_OPTIONS}
                  placeholder="Select class"
                  error={errFor('medicalInsuranceClass')}
                />
              </div>
              <div data-field="medicalCompanyCoverage">
                <Select
                  label="Company coverage %"
                  value={form.medicalCompanyCoverage}
                  onChange={(value) => {
                    clearErrors()
                    setForm((current) => ({ ...current, medicalCompanyCoverage: value }))
                  }}
                  options={COVER_OPTIONS}
                  placeholder="Select %"
                  error={errFor('medicalCompanyCoverage')}
                />
              </div>
              <Input
                label="Medical insurance number"
                value={form.medicalInsuranceNumber}
                onChange={update('medicalInsuranceNumber')}
              />
            </>
          ) : null}
        </div>
        <Alert tone="info">
          Medical insurance card upload is on Employee Documents.
        </Alert>
        {form.maritalStatus === 'married' ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium text-foreground">Family medical insurance</p>
            {!familyRows.length ? (
              <p className="text-sm text-muted">Add spouse / dependents on Family Information first.</p>
            ) : (
              familyRows.map((row) => (
                <div key={row.key} className="rounded-lg border border-border p-3">
                  <p className="text-sm font-medium text-foreground">{row.name}</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <Select
                      label="Covered"
                      value={row.covered}
                      onChange={(value) => setFamilyMedical(row.key, {
                        covered: value,
                        class: value === 'yes' ? row.class : '',
                        companyCoverage: value === 'yes' ? row.companyCoverage : '',
                      })}
                      options={YES_NO_OPTIONS}
                      placeholder="Select"
                    />
                    {row.covered === 'yes' ? (
                      <>
                        <Select
                          label="Class"
                          value={row.class}
                          onChange={(value) => setFamilyMedical(row.key, { class: value })}
                          options={MED_CLASS_OPTIONS}
                          placeholder="Select"
                        />
                        <Select
                          label="Company %"
                          value={row.companyCoverage}
                          onChange={(value) => setFamilyMedical(row.key, { companyCoverage: value })}
                          options={COVER_OPTIONS}
                          placeholder="Select"
                        />
                      </>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <p className="text-sm text-muted">Family medical options appear when marital status is Married.</p>
        )}
      </LockFields>
    )
  }

  if (section === 'vacation') {
    return (
      <LockFields locked={readOnly}>
        <div data-field="vacationEntitlement">
          <Select
            label="Vacation entitlement"
            value={form.vacationEntitlement}
            onChange={(value) => {
              clearErrors()
              setForm((current) => ({ ...current, vacationEntitlement: value }))
            }}
            options={[
              { value: '14', label: '14 days' },
              { value: '21', label: '21 days' },
            ]}
            placeholder="Select days"
            hint="< 5 years → 14 · ≥ 5 years or managers → 21 (manual select)"
            error={errFor('vacationEntitlement')}
          />
        </div>
      </LockFields>
    )
  }

  if (section === 'social') {
    return (
      <LockFields locked={readOnly} className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Social security number" value={form.socialSecurityNumber} readOnly hint="From Government Information" />
          <Input label="Tax number" value={form.taxNumber} readOnly hint="From Government Information" />
          {form.maritalStatus === 'married' ? (
            <>
              <Input label="Spouse social security number" value={form.spouseSocialSecurityNumber} readOnly />
              <Input label="Spouse tax number" value={form.spouseTaxNumber} readOnly />
            </>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Basic salary (JOD)" type="number" min="0" step="0.01" value={form.basicSalary} onChange={update('basicSalary')} />
          <Input label="Fixed transportation (JOD)" type="number" min="0" step="0.01" value={form.fixedTransportation} onChange={update('fixedTransportation')} />
          <Input label="Fixed housing (JOD)" type="number" min="0" step="0.01" value={form.fixedHousing} onChange={update('fixedHousing')} />
          <Input label="Other fixed allowances (JOD)" type="number" min="0" step="0.01" value={form.otherFixedAllowances} onChange={update('otherFixedAllowances')} />
        </div>
        <div className="rounded-lg border border-border bg-surface px-4 py-3 text-sm">
          <p className="font-medium text-foreground">Social security calculation</p>
          <p className="mt-2 text-muted">Total fixed wage: {ss.total.toFixed(2)} JOD</p>
          <p className="text-muted">Applicable wage (cap 3,733): {ss.capped.toFixed(2)} JOD</p>
          <p className="mt-2 text-foreground">Employee share (7.25%): <b>{ss.employeeShare.toFixed(2)} JOD</b></p>
          <p className="text-foreground">Company share (14.25%): <b>{ss.companyShare.toFixed(2)} JOD</b></p>
          <p className="mt-2 text-xs text-muted">Tax deduction formula: pending client.</p>
        </div>
      </LockFields>
    )
  }

  if (section === 'expat') {
    if (!isExpat) {
      return (
        <Alert tone="info">
          Expatriate fields show only when Employee type is Expat.
        </Alert>
      )
    }
    return (
      <LockFields locked={readOnly} className="grid gap-3 sm:grid-cols-2">
        <div data-field="visaNumber">
          <Input
            label="Visa number"
            value={form.visaNumber}
            onChange={update('visaNumber')}
            error={errFor('visaNumber')}
          />
        </div>
        <div data-field="visaExpiryDate">
          <DatePicker
            label="Visa expiry date"
            value={asDate(form.visaExpiryDate)}
            onChange={(value) => {
              clearErrors()
              setForm((current) => ({
                ...current,
                visaExpiryDate: value,
              }))
            }}
            error={errFor('visaExpiryDate')}
          />
        </div>
        <div data-field="workPermitNumber">
          <Input
            label="Work permit number"
            value={form.workPermitNumber}
            onChange={update('workPermitNumber')}
            error={errFor('workPermitNumber')}
          />
        </div>
        <div data-field="workPermitExpiryDate">
          <DatePicker
            label="Work permit expiry date"
            value={asDate(form.workPermitExpiryDate)}
            onChange={(value) => {
              clearErrors()
              setForm((current) => ({
                ...current,
                workPermitExpiryDate: value,
              }))
            }}
            error={errFor('workPermitExpiryDate')}
          />
        </div>
        <div className="sm:col-span-2">
          <Input label="Ticket details" value={form.ticketDetails} onChange={update('ticketDetails')} />
        </div>
      </LockFields>
    )
  }

  if (section === 'documents') {
    const fields = [
      'passport',
      'nationalId',
      'medicalInsuranceCard',
      'noCriminalRecord',
      'cv',
      'educationCertificates',
      'employmentCertificates',
      'otherCertificates',
      'familyBook',
      'bankDetails',
    ]
    if (isExpat) {
      fields.splice(2, 0, 'visa', 'workPermit')
    }

    return (
      <div className="flex flex-col gap-3">
        {!employeeId ? (
          <Alert tone="info">
            Files chosen here upload when you Save the new employee.
          </Alert>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map((key) => (
            <DocFileField
              key={key}
              label={DOC_FIELD_LABELS[key] || key}
              saved={form.documents?.[key]}
              pendingFile={pendingDocs?.[key]}
              readOnly={readOnly}
              onPick={(file) => { void handleDocPick(key, file) }}
              onClear={() => { void handleDocClear(key) }}
              onView={() => {
                const url = form.documents?.[key]?.url
                if (url) {
                  openAuthenticatedFile(url).catch((err) => {
                    if (setDocError) setDocError(err.message || 'Could not open file')
                  })
                }
              }}
            />
          ))}
        </div>
        {!isExpat ? (
          <p className="text-sm text-muted">Visa / work permit uploads appear when Employee type is Expat.</p>
        ) : null}
      </div>
    )
  }

  return null
}
