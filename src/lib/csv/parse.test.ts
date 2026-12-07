import { describe, expect, it } from 'vitest'
import { CsvImportError, parseCsv, parseCsvRows } from './parse'

const googleHeaders = [
  'Name',
  'Given Name',
  'Family Name',
  'Organization 1 - Name',
  'Organization 1 - Title',
  'E-mail 1 - Type',
  'E-mail 1 - Value',
  'E-mail 2 - Value',
  'Phone 1 - Type',
  'Phone 1 - Value',
  'Phone 2 - Value',
  'Notes',
  'Group Membership',
  'Address 1 - Street',
  'Address 1 - City',
  'Address 1 - Region',
  'Address 1 - Postal Code',
  'Address 1 - Country',
  'Birthday',
  'Photo'
].join(',')

const googleRow = [
  '"Sharma, Ram"',
  'Ram',
  'Sharma',
  'Acme',
  'Founder',
  'Home',
  'ram@acme.io',
  'ram@personal.example.com',
  'Mobile',
  '"+91 98765 43210"',
  '022 2345 6789',
  '"Met at conf, 2019"',
  '* myContacts ::: Friends',
  '12 MG Road',
  'Bangalore',
  'Karnataka',
  '560001',
  'India',
  '1990-04-15',
  'https://example.com/photo.jpg'
].join(',')

describe('parseCsv (Google export)', () => {
  it('maps Google columns by header name, not position', () => {
    const { contacts, errors } = parseCsv(`${googleHeaders}\r\n${googleRow}\r\n`)
    expect(errors).toHaveLength(0)
    expect(contacts).toHaveLength(1)
    const contact = contacts[0]
    expect(contact.fn).toBe('Sharma, Ram')
    expect(contact.n).toEqual({ family: 'Sharma', given: 'Ram', additional: undefined, prefix: undefined, suffix: undefined })
    expect(contact.orgComponents).toEqual(['Acme'])
    expect(contact.title).toBe('Founder')
    expect(contact.emails).toEqual([
      { value: 'ram@acme.io', type: 'HOME' },
      { value: 'ram@personal.example.com' }
    ])
    expect(contact.phones).toEqual([
      { value: '+91 98765 43210', type: 'MOBILE' },
      { value: '022 2345 6789' }
    ])
    expect(contact.notes).toEqual(['Met at conf, 2019'])
    expect(contact.categories).toEqual(['Friends'])
    expect(contact.addresses[0].components).toEqual(['', '', '12 MG Road', 'Bangalore', 'Karnataka', '560001', 'India'])
    expect(contact.bdayLine).toBe('BDAY:1990-04-15')
    expect(contact.photoLine).toBe('PHOTO;VALUE=URI:https://example.com/photo.jpg')
  })

  it('still parses when optional columns are absent', () => {
    const { contacts } = parseCsv('Name,Phone 1 - Value\r\nSolo,9876543210\r\n')
    expect(contacts).toHaveLength(1)
    expect(contacts[0].fn).toBe('Solo')
    expect(contacts[0].phones).toEqual([{ value: '9876543210' }])
    expect(contacts[0].emails).toEqual([])
  })
})

describe('parseCsv (generic dialect)', () => {
  it('accepts a simple Name, Phone, Email file', () => {
    const { contacts } = parseCsv('Name,Phone,Email\r\nAsha Rao,+1 415 555 0100,asha@example.com\r\n')
    expect(contacts).toHaveLength(1)
    expect(contacts[0].fn).toBe('Asha Rao')
    expect(contacts[0].phones).toEqual([{ value: '+1 415 555 0100' }])
    expect(contacts[0].emails).toEqual([{ value: 'asha@example.com' }])
  })

  it('derives a display name from first and last name columns', () => {
    const { contacts } = parseCsv('First Name,Last Name,Email\r\nAsha,Rao,asha@example.com\r\n')
    expect(contacts[0].fn).toBe('Asha Rao')
    expect(contacts[0].n?.given).toBe('Asha')
    expect(contacts[0].n?.family).toBe('Rao')
  })
})

describe('CSV parsing edge cases', () => {
  it('handles quoted commas, escaped quotes and embedded newlines', () => {
    const text = 'Name,Notes\r\n"Rao, Asha","Said ""hello""\r\nSecond line"\r\n'
    const { rows } = parseCsvRows(text)
    expect(rows).toHaveLength(2)
    expect(rows[1].cells).toEqual(['Rao, Asha', 'Said "hello"\nSecond line'])
  })

  it('rejects a CSV without a name column', () => {
    expect(() => parseCsv('Phone,Email\r\n123,test@example.com\r\n')).toThrow(CsvImportError)
  })

  it('rejects an empty CSV', () => {
    expect(() => parseCsv('')).toThrow(CsvImportError)
  })

  it('preserves unknown columns as raw lines', () => {
    const { contacts } = parseCsv('Name,Nickname\r\nAsha,Rao\r\n')
    expect(contacts[0].rawLines).toContain('X-CSV-NICKNAME:Rao')
  })

  it('preserves values beyond the header row and reports the row', () => {
    const { contacts, errors } = parseCsv('Name,Phone\r\nAsha,123,extra\r\n')
    expect(contacts[0].rawLines).toContain('X-CSV-EXTRA-1:extra')
    expect(errors.some((error) => /no column header/i.test(error.message))).toBe(true)
  })

  it('parses a 200-row file', () => {
    const rows = ['Name,Phone,Email']
    for (let i = 0; i < 200; i++) rows.push(`Person ${i},900000${String(i).padStart(4, '0')},p${i}@example.com`)
    const { contacts } = parseCsv(rows.join('\r\n'))
    expect(contacts).toHaveLength(200)
    expect(contacts[199].fn).toBe('Person 199')
  })
})
