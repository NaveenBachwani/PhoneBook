import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv/parse'
import { dedupeContacts } from './vcard/dedupe'
import { applyCleanRules } from './rules'
import { generateVCard } from './vcard/generate'
import { parseVCard } from './vcard/parse'

describe('no-AI GUI pipeline', () => {
  it('imports CSV, merges duplicates, applies rules and round-trips to vCard', () => {
    const csv = [
      'Name,Phone,Email,Notes',
      'RAM K SHARMA,+1 415 555 0100,ram@acme.io,met at conf',
      'Ram Sharma,415 555 0100,ram@personal.example.com,school friend'
    ].join('\r\n')

    const parsed = parseCsv(csv)
    const deduped = dedupeContacts(parsed.contacts)
    const cleaned = applyCleanRules(deduped.contacts, { titleCaseNames: true, stripPlusOne: true })
    const output = parseVCard(generateVCard(cleaned))

    expect(deduped.groups).toHaveLength(1)
    expect(output.errors).toHaveLength(0)
    expect(output.contacts).toHaveLength(1)

    const contact = output.contacts[0]
    expect(contact.fn).toBe('Ram K Sharma')
    expect(contact.phones.map((phone) => phone.value)).toEqual(['415 555 0100'])
    expect(contact.notes.join(' ')).toContain('met at conf')
    expect(contact.notes.join(' ')).toContain('school friend')
    expect(contact.emails.map((email) => email.value)).toEqual(
      expect.arrayContaining(['ram@acme.io', 'ram@personal.example.com'])
    )
  })
})
