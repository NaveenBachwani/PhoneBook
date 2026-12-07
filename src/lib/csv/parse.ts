import type { Contact, ContactAddress, ContactPoint, ParseError, ParseResult } from '../vcard/types'
import { escapeText, randomId } from '../vcard/parse'

export class CsvImportError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CsvImportError'
  }
}

interface CsvRow {
  cells: string[]
  line: number
}

interface EmailColumn {
  value: number
  type?: number
}

interface PhoneColumn {
  value: number
  type?: number
  fallbackType?: string
}

interface AddressColumns {
  type?: number
  formatted?: number
  poBox?: number
  extended?: number
  street?: number
  city?: number
  region?: number
  postal?: number
  country?: number
}

interface OrgColumns {
  name?: number
  title?: number
}

interface ColumnMap {
  headers: string[]
  normalized: string[]
  used: Set<number>
  name?: number
  given?: number
  family?: number
  additional?: number
  prefix?: number
  suffix?: number
  emails: EmailColumn[]
  phones: PhoneColumn[]
  addresses: AddressColumns[]
  orgs: OrgColumns[]
  notes?: number
  categories?: number
  birthday?: number
  photo?: number
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

function sanitizeHeader(value: string): string {
  const slug = value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'FIELD'
}

export function parseCsvRows(text: string): { rows: CsvRow[]; errors: ParseError[] } {
  const source = text.replace(/^\uFEFF/, '')
  const rows: CsvRow[] = []
  const errors: ParseError[] = []
  let cells: string[] = []
  let field = ''
  let inQuotes = false
  let line = 1
  let rowLine = 1
  let i = 0

  const pushField = () => {
    cells.push(field)
    field = ''
  }

  const pushRow = () => {
    pushField()
    if (cells.some((cell) => cell.trim() !== '')) rows.push({ cells, line: rowLine })
    cells = []
  }

  while (i < source.length) {
    const ch = source[i]
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        inQuotes = false
        i++
        continue
      }
      if (ch === '\r' && source[i + 1] === '\n') {
        field += '\n'
        line++
        i += 2
        continue
      }
      if (ch === '\n' || ch === '\r') {
        field += '\n'
        line++
        i++
        continue
      }
      field += ch
      i++
      continue
    }

    if (ch === '"') {
      if (field === '') {
        inQuotes = true
        i++
        continue
      }
      field += ch
      i++
      continue
    }
    if (ch === ',') {
      pushField()
      i++
      continue
    }
    if (ch === '\r' && source[i + 1] === '\n') {
      pushRow()
      line++
      rowLine = line
      i += 2
      continue
    }
    if (ch === '\n' || ch === '\r') {
      pushRow()
      line++
      rowLine = line
      i++
      continue
    }
    field += ch
    i++
  }

  if (inQuotes) {
    errors.push({ line: rowLine, message: 'Unterminated quoted field - the row was kept as read' })
  }
  if (field !== '' || cells.length > 0) pushRow()
  return { rows, errors }
}

function firstIndex(
  normalized: string[],
  used: Set<number>,
  names: string[]
): number | undefined {
  for (const name of names) {
    const index = normalized.indexOf(name)
    if (index !== -1) {
      used.add(index)
      return index
    }
  }
  return undefined
}

function buildColumnMap(headers: string[]): ColumnMap {
  const normalized = headers.map(normalizeHeader)
  const used = new Set<number>()
  const find = (...names: string[]) => firstIndex(normalized, used, names)

  const map: ColumnMap = {
    headers,
    normalized,
    used,
    name: find('name', 'full name', 'display name'),
    given: find('given name', 'first name'),
    family: find('family name', 'last name', 'surname'),
    additional: find('additional name', 'middle name'),
    prefix: find('name prefix'),
    suffix: find('name suffix'),
    emails: [],
    phones: [],
    addresses: [],
    orgs: [],
    notes: find('notes', 'note'),
    categories: find('group membership', 'groups', 'labels', 'categories'),
    birthday: find('birthday', 'birthdate'),
    photo: find('photo')
  }

  const emailPattern = /^e-?mail(?: (\d+))? - (type|value)$/
  for (let i = 0; i < normalized.length; i++) {
    const match = emailPattern.exec(normalized[i])
    if (!match) continue
    used.add(i)
    if (match[2] === 'value') {
      const typeName = match[1] ? `e-mail ${match[1]} - type` : 'e-mail type'
      map.emails.push({ value: i, type: normalized.indexOf(typeName) })
    }
  }
  const plainEmail = find('email', 'e-mail', 'email address', 'e-mail address')
  if (plainEmail !== undefined && !map.emails.some((column) => column.value === plainEmail)) {
    map.emails.push({ value: plainEmail })
  }

  const phonePattern = /^phone(?: (\d+))? - (type|value)$/
  for (let i = 0; i < normalized.length; i++) {
    const match = phonePattern.exec(normalized[i])
    if (!match) continue
    used.add(i)
    if (match[2] === 'value') {
      const typeName = match[1] ? `phone ${match[1]} - type` : 'phone type'
      map.phones.push({ value: i, type: normalized.indexOf(typeName) })
    }
  }
  const plainPhones: { names: string[]; type?: string }[] = [
    { names: ['phone', 'phone number', 'tel', 'telephone'] },
    { names: ['mobile', 'mobile phone', 'cell', 'cell phone'], type: 'MOBILE' },
    { names: ['home phone'], type: 'HOME' },
    { names: ['work phone'], type: 'WORK' }
  ]
  for (const plain of plainPhones) {
    const index = find(...plain.names)
    if (index !== undefined) map.phones.push({ value: index, fallbackType: plain.type })
  }

  const addressNumbers = new Map<string, AddressColumns>()
  const addressPattern = /^address(?: (\d+))? - (type|formatted|po box|extended address|street|city|region|postal code|country)$/
  for (let i = 0; i < normalized.length; i++) {
    const match = addressPattern.exec(normalized[i])
    if (!match) continue
    used.add(i)
    const number = match[1] ?? '1'
    const entry = addressNumbers.get(number) ?? {}
    const part = match[2]
    if (part === 'type') entry.type = i
    else if (part === 'formatted') entry.formatted = i
    else if (part === 'po box') entry.poBox = i
    else if (part === 'extended address') entry.extended = i
    else if (part === 'street') entry.street = i
    else if (part === 'city') entry.city = i
    else if (part === 'region') entry.region = i
    else if (part === 'postal code') entry.postal = i
    else if (part === 'country') entry.country = i
    addressNumbers.set(number, entry)
  }
  const plainAddress = find('address', 'address 1', 'formatted address')
  if (plainAddress !== undefined) {
    if (addressNumbers.size === 0) {
      addressNumbers.set('1', { formatted: plainAddress })
    } else {
      const first = addressNumbers.values().next().value as AddressColumns
      if (first.formatted === undefined) first.formatted = plainAddress
      else addressNumbers.set('plain', { formatted: plainAddress })
    }
  }
  map.addresses = [...addressNumbers.values()]

  const orgNumbers = new Map<string, OrgColumns>()
  const orgPattern = /^organization(?: (\d+))? - (name|title|type)$/
  for (let i = 0; i < normalized.length; i++) {
    const match = orgPattern.exec(normalized[i])
    if (!match) continue
    used.add(i)
    const number = match[1] ?? '1'
    const entry = orgNumbers.get(number) ?? {}
    if (match[2] === 'name') entry.name = i
    else if (match[2] === 'title') entry.title = i
    orgNumbers.set(number, entry)
  }
  const plainOrg = find('organization', 'company')
  if (plainOrg !== undefined) {
    if (orgNumbers.size === 0) {
      orgNumbers.set('1', { name: plainOrg })
    } else {
      const first = orgNumbers.values().next().value as OrgColumns
      if (first.name === undefined) first.name = plainOrg
      else orgNumbers.set('plain', { name: plainOrg })
    }
  }
  const plainTitle = find('title', 'job title')
  if (plainTitle !== undefined) {
    if (orgNumbers.size === 0) orgNumbers.set('1', { title: plainTitle })
    else {
      const first = orgNumbers.values().next().value as OrgColumns
      if (first.title === undefined) first.title = plainTitle
    }
  }
  map.orgs = [...orgNumbers.values()]

  return map
}

function cell(row: CsvRow, index: number | undefined): string {
  if (index === undefined) return ''
  return (row.cells[index] ?? '').trim()
}

function cleanType(value: string): string | undefined {
  const type = value.replace(/^\*\s*/, '').trim().toUpperCase()
  return type || undefined
}

function point(value: string, type?: string): ContactPoint {
  const trimmed = value.trim()
  return type ? { value: trimmed, type } : { value: trimmed }
}

function parseMembership(value: string): string[] {
  const chunks = value.includes(':::') ? value.split(':::') : value.split(/[;,]/)
  return chunks
    .map((chunk) => chunk.replace(/^\*\s*/, '').trim())
    .filter((chunk) => chunk && !/^my contacts$/i.test(chunk) && !/^mycontacts$/i.test(chunk))
}

function birthdayLine(value: string): string | undefined {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value) || /^--\d{2}-\d{2}$/.test(value)) {
    return `BDAY:${value}`
  }
  const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(value)
  if (compact) return `BDAY:${compact[1]}-${compact[2]}-${compact[3]}`
  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value)
  if (slash) {
    return `BDAY:${slash[3]}-${slash[1].padStart(2, '0')}-${slash[2].padStart(2, '0')}`
  }
  return undefined
}

function rowContact(row: CsvRow, map: ColumnMap, errors: ParseError[]): Contact {
  const rawLines: string[] = []
  const preserve = (header: string, value: string) => {
    if (!value.trim()) return
    rawLines.push(`X-CSV-${sanitizeHeader(header)}:${escapeText(value)}`)
  }

  const fullName = cell(row, map.name)
  const given = cell(row, map.given)
  const family = cell(row, map.family)
  const additional = cell(row, map.additional)
  const prefix = cell(row, map.prefix)
  const suffix = cell(row, map.suffix)
  const nameParts = { family, given, additional, prefix, suffix }

  const emails: ContactPoint[] = []
  for (const column of map.emails) {
    const value = cell(row, column.value)
    if (value) emails.push(point(value, cleanType(cell(row, column.type))))
  }

  const phones: ContactPoint[] = []
  for (const column of map.phones) {
    const value = cell(row, column.value)
    if (value) {
      phones.push(point(value, cleanType(cell(row, column.type)) ?? column.fallbackType))
    }
  }

  const addresses: ContactAddress[] = []
  for (const columns of map.addresses) {
    const formatted = cell(row, columns.formatted)
    const components = [
      cell(row, columns.poBox),
      cell(row, columns.extended),
      cell(row, columns.street),
      cell(row, columns.city),
      cell(row, columns.region),
      cell(row, columns.postal),
      cell(row, columns.country)
    ]
    const structured = components.some((part) => part)
    if (structured) {
      addresses.push({ type: cleanType(cell(row, columns.type)), components })
      if (formatted) preserve(map.headers[columns.formatted!], formatted)
    } else if (formatted) {
      addresses.push({
        type: cleanType(cell(row, columns.type)),
        components: ['', '', formatted, '', '', '', '']
      })
    }
  }

  let orgComponents: string[] | undefined
  let title: string | undefined
  for (let i = 0; i < map.orgs.length; i++) {
    const columns = map.orgs[i]
    const name = cell(row, columns.name)
    const orgTitle = cell(row, columns.title)
    if (i === 0) {
      if (name) orgComponents = [name]
      if (orgTitle) title = orgTitle
    } else {
      if (columns.name !== undefined) preserve(map.headers[columns.name], name)
      if (columns.title !== undefined) preserve(map.headers[columns.title], orgTitle)
    }
  }

  const note = cell(row, map.notes)
  const categories = parseMembership(cell(row, map.categories))

  let bdayLine: string | undefined
  const birthday = cell(row, map.birthday)
  if (birthday) {
    bdayLine = birthdayLine(birthday)
    if (!bdayLine && map.birthday !== undefined) preserve(map.headers[map.birthday], birthday)
  }

  let photoLine: string | undefined
  const photo = cell(row, map.photo)
  if (photo) {
    if (/^https?:\/\//i.test(photo)) photoLine = `PHOTO;VALUE=URI:${escapeText(photo)}`
    else if (map.photo !== undefined) preserve(map.headers[map.photo], photo)
  }

  map.normalized.forEach((_, index) => {
    if (map.used.has(index)) return
    preserve(map.headers[index], row.cells[index] ?? '')
  })

  if (row.cells.length > map.headers.length) {
    const extras = row.cells.slice(map.headers.length)
    extras.forEach((value, index) => preserve(`EXTRA-${index + 1}`, value))
    errors.push({
      line: row.line,
      message: `Row has ${extras.length} value(s) with no column header - preserved as X-CSV-EXTRA`
    })
  }

  const fn =
    fullName ||
    [prefix, given, additional, family, suffix].filter(Boolean).join(' ').trim() ||
    emails[0]?.value ||
    'Unnamed'

  const contact: Contact = {
    id: randomId(),
    fn,
    emails,
    phones,
    addresses,
    notes: note ? [note] : [],
    categories,
    rawLines
  }
  if (Object.values(nameParts).some(Boolean)) {
    contact.n = {
      family: family || undefined,
      given: given || undefined,
      additional: additional || undefined,
      prefix: prefix || undefined,
      suffix: suffix || undefined
    }
  }
  if (orgComponents) contact.orgComponents = orgComponents
  if (title) contact.title = title
  if (bdayLine) contact.bdayLine = bdayLine
  if (photoLine) contact.photoLine = photoLine
  return contact
}

export function parseCsv(text: string): ParseResult {
  const { rows, errors } = parseCsvRows(text)
  if (rows.length === 0) {
    throw new CsvImportError(
      'That CSV file is empty. Export your contacts from Google Contacts, then try again.'
    )
  }

  const headers = rows[0].cells
  const map = buildColumnMap(headers)
  const hasName = map.name !== undefined || map.given !== undefined || map.family !== undefined
  if (!hasName) {
    throw new CsvImportError(
      'This CSV does not have a Name (or Given/Family Name) column. In Google Contacts, use Export and choose Google CSV, or use a file with Name, Phone and Email columns.'
    )
  }

  const contacts = rows.slice(1).map((row) => rowContact(row, map, errors))
  return { contacts, errors }
}
