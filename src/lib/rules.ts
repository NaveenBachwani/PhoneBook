import type { Contact, ContactName } from './vcard/types'

export interface CleanRules {
  titleCaseNames: boolean
  stripPlusOne: boolean
}

export const NO_CLEAN_RULES: CleanRules = {
  titleCaseNames: false,
  stripPlusOne: false
}

export function titleCaseName(value: string): string {
  return value
    .toLowerCase()
    .replace(/(^|[\s'-])(\p{L})/gu, (_match, separator: string, letter: string) => {
      return separator + letter.toUpperCase()
    })
}

export function stripPlusOne(value: string): string {
  return value.replace(/^(\s*)\+1[\s.-]*(?=[\d(])/, '$1')
}

function optionalTitleCase(value: string | undefined): string | undefined {
  return value ? titleCaseName(value) : value
}

function tidyContact(contact: Contact, rules: CleanRules): Contact {
  let changed = false

  let fn = contact.fn
  if (rules.titleCaseNames) {
    const next = titleCaseName(fn)
    if (next !== fn) {
      fn = next
      changed = true
    }
  }

  let n: ContactName | undefined = contact.n
  if (rules.titleCaseNames && n) {
    const next: ContactName = {
      family: optionalTitleCase(n.family),
      given: optionalTitleCase(n.given),
      additional: optionalTitleCase(n.additional),
      prefix: optionalTitleCase(n.prefix),
      suffix: optionalTitleCase(n.suffix)
    }
    if (
      next.family !== n.family ||
      next.given !== n.given ||
      next.additional !== n.additional ||
      next.prefix !== n.prefix ||
      next.suffix !== n.suffix
    ) {
      n = next
      changed = true
    }
  }

  let phones = contact.phones
  if (rules.stripPlusOne) {
    const next = contact.phones.map((phone) => {
      const value = stripPlusOne(phone.value)
      return value === phone.value ? phone : { ...phone, value }
    })
    if (next.some((phone, index) => phone !== contact.phones[index])) {
      phones = next
      changed = true
    }
  }

  return changed ? { ...contact, fn, n, phones } : contact
}

export function applyCleanRules(contacts: Contact[], rules: CleanRules): Contact[] {
  if (!rules.titleCaseNames && !rules.stripPlusOne) return contacts
  return contacts.map((contact) => tidyContact(contact, rules))
}
