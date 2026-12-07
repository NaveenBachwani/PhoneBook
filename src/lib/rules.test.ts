import { describe, expect, it } from 'vitest'
import { applyCleanRules, stripPlusOne, titleCaseName } from './rules'
import type { Contact } from './vcard/types'

function make(overrides: Partial<Contact> = {}): Contact {
  return {
    id: crypto.randomUUID(),
    fn: 'Test Person',
    emails: [],
    phones: [],
    addresses: [],
    notes: [],
    categories: [],
    rawLines: [],
    ...overrides
  }
}

describe('titleCaseName', () => {
  it('normalizes all-caps names while keeping initials and separators', () => {
    expect(titleCaseName('RAM K SHARMA')).toBe('Ram K Sharma')
    expect(titleCaseName("o'connor")).toBe("O'Connor")
    expect(titleCaseName('anne-marie')).toBe('Anne-Marie')
  })
})

describe('stripPlusOne', () => {
  it('removes only a leading +1 prefix', () => {
    expect(stripPlusOne('+1 415 555 0100')).toBe('415 555 0100')
    expect(stripPlusOne('+14155550100')).toBe('4155550100')
    expect(stripPlusOne('+1 (415) 555-0100')).toBe('(415) 555-0100')
    expect(stripPlusOne('+91 98765 43210')).toBe('+91 98765 43210')
    expect(stripPlusOne('415 555 0100')).toBe('415 555 0100')
  })
})

describe('applyCleanRules', () => {
  it('returns the same contacts when no rule is selected', () => {
    const contacts = [make()]
    expect(applyCleanRules(contacts, { titleCaseNames: false, stripPlusOne: false })).toBe(contacts)
  })

  it('title-cases the display and structured name only', () => {
    const contact = make({
      fn: 'RAM K SHARMA',
      n: { given: 'RAM', family: 'SHARMA' },
      emails: [{ value: 'RAM@ACME.IO' }]
    })
    const [cleaned] = applyCleanRules([contact], { titleCaseNames: true, stripPlusOne: false })
    expect(cleaned.fn).toBe('Ram K Sharma')
    expect(cleaned.n).toEqual({ family: 'Sharma', given: 'Ram', additional: undefined, prefix: undefined, suffix: undefined })
    expect(cleaned.emails).toEqual([{ value: 'RAM@ACME.IO' }])
    expect(contact.fn).toBe('RAM K SHARMA')
  })

  it('strips a leading +1 from phones without touching other fields', () => {
    const contact = make({
      phones: [
        { value: '+1 415 555 0100', type: 'CELL' },
        { value: '+91 98765 43210' }
      ]
    })
    const [cleaned] = applyCleanRules([contact], { titleCaseNames: false, stripPlusOne: true })
    expect(cleaned.phones).toEqual([
      { value: '415 555 0100', type: 'CELL' },
      { value: '+91 98765 43210' }
    ])
  })
})
