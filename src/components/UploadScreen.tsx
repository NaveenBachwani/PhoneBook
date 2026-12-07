import { useRef, useState } from 'react'
import { parseCsv, CsvImportError } from '../lib/csv/parse'
import { parseVCard } from '../lib/vcard/parse'
import type { ParseResult } from '../lib/vcard/types'
import InfoTip from './InfoTip'

type FileKind = 'vcf' | 'csv'

function detectFileKind(name: string, text: string): FileKind | null {
  if (/\.vcf$/i.test(name)) return 'vcf'
  if (/\.csv$/i.test(name)) return 'csv'
  const head = text.replace(/^\uFEFF/, '').trimStart()
  if (/^BEGIN:VCARD/i.test(head)) return 'vcf'
  const firstLine = head.split(/\r?\n/, 1)[0] ?? ''
  if (firstLine.includes(',')) return 'csv'
  return null
}

interface Props {
  onParsed: (result: ParseResult) => void
}

export default function UploadScreen({ onParsed }: Props) {
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ParseResult | null>(null)
  const [kind, setKind] = useState<FileKind | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  async function handleFile(file: File) {
    setError(null)
    setResult(null)
    setKind(null)
    const text = await file.text()
    const detected = detectFileKind(file.name, text)
    if (!detected) {
      setError('That does not look like a .vcf or .csv file. Export from Google Contacts using vCard or Google CSV format.')
      return
    }
    try {
      const parsed = detected === 'csv' ? parseCsv(text) : parseVCard(text)
      if (parsed.contacts.length === 0) {
        setError('No contacts found in this file. Make sure you exported contacts (not calendar or mail).')
        return
      }
      setKind(detected)
      setResult(parsed)
    } catch (err) {
      if (err instanceof CsvImportError) {
        setError(err.message)
      } else {
        setError(
          detected === 'csv'
            ? 'We could not read this CSV. In Google Contacts, use Export and choose Google CSV, then try again.'
            : 'We could not read this file. Is it a valid vCard export?'
        )
      }
    }
  }

  return (
    <section className="card">
      <h1>Clean up your Google Contacts</h1>
      <p className="muted">
        Fixes messy names, suggests categories, tidies duplicate junk in notes - then gives you a
        clean file to import back.
      </p>
      <div className="privacy">
        This page runs entirely in your browser. Your contact file is never uploaded to us.
        When you later run <strong>Clean with AI</strong>, names, emails, notes, organization and
        job title go directly to the AI provider you choose; phones, addresses, birthdays and
        photos do not.
      </div>
      <InfoTip />
      <div
        className={`dropzone${dragOver ? ' active' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          const file = e.dataTransfer.files[0]
          if (file) void handleFile(file)
        }}
      >
        <p><strong>Drop your .vcf or .csv file here</strong> or click to choose a file</p>
        <p className="muted">
          Don't have one? Open contacts.google.com on your computer, click the Export button
          (upward-arrow icon at the top of your contacts list) and choose vCard or Google CSV
          format.
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".vcf,.csv,text/vcard,text/csv"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void handleFile(file)
          }}
        />
      </div>
      <details>
        <summary>Which CSV files work?</summary>
        <p>
          Google Contacts exports work as-is. Simple files with a header row and{' '}
          <strong>Name</strong>, <strong>Phone</strong> and <strong>Email</strong> columns also
          work; extra columns are kept where possible.
        </p>
        <pre>{`Name,Phone,Email
Asha Rao,+1 415 555 0100,asha@example.com`}</pre>
      </details>
      {error && <p className="badge warn" style={{ padding: '0.5rem 0.75rem' }}>{error}</p>}
      {result && (
        <>
          <p>
            Found <strong>{result.contacts.length}</strong> contacts.
            {result.errors.length > 0 && (
              <> {result.errors.length} {kind === 'csv' ? 'row' : 'line'}(s) had notes - data was preserved wherever possible.</>
            )}
          </p>
          <button className="primary" onClick={() => onParsed(result)}>
            Preview &amp; continue
          </button>
        </>
      )}
    </section>
  )
}
