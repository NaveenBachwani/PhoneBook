import { beforeEach, describe, expect, it, vi } from 'vitest'
import { custom, ProviderError } from './providers'
import { egress } from './egress'
import type { LLMContactUpdate } from './vcard/types'

const baseUrl = 'https://api.fireworks.ai/inference/v1'
const model = 'accounts/fireworks/models/test-model'
const config = { baseUrl, model }

const mockFetch = vi.fn()

beforeEach(() => {
  mockFetch.mockReset()
  vi.stubGlobal('fetch', mockFetch)
  egress.clear()
})

function updatesWire(updates: LLMContactUpdate[]): string {
  return JSON.stringify({ choices: [{ message: { content: JSON.stringify({ updates }) } }] })
}

describe('custom OpenAI-compatible provider', () => {
  it('posts to the user endpoint with the chosen model and bearer key', async () => {
    const updates: LLMContactUpdate[] = [{ id: '1', cleaned_fn: 'Asha', category: 'other' }]
    mockFetch.mockResolvedValue(new Response(updatesWire(updates), { status: 200 }))

    const result = await custom.call('secret', 'payload', 1, undefined, config)

    expect(result).toEqual(updates)
    expect(mockFetch).toHaveBeenCalledTimes(1)
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(`${baseUrl}/chat/completions`)
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secret')
    const body = JSON.parse(init.body as string) as {
      model: string
      messages: { role: string; content: string }[]
      response_format: { type: string }
    }
    expect(body.model).toBe(model)
    expect(body.messages[0]).toEqual({ role: 'user', content: 'payload' })
    expect(body.response_format).toEqual({ type: 'json_object' })
    expect(egress.entries()[0].provider).toBe('custom')
    expect(egress.entries()[0].endpoint).toBe(`${baseUrl}/chat/completions`)
  })

  it('tests the key against the endpoint models URL', async () => {
    mockFetch.mockResolvedValue(new Response('{}', { status: 200 }))
    await expect(custom.testKey('secret', config)).resolves.toBe(true)
    const [url, init] = mockFetch.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(`${baseUrl}/models`)
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer secret')
  })

  it('requires https and rejects plain http', async () => {
    await expect(custom.testKey('secret', { baseUrl: 'http://localhost:8080/v1', model })).rejects.toThrow(
      /https:\/\//
    )
  })

  it('rejects a missing or malformed base URL', async () => {
    await expect(custom.testKey('secret', { baseUrl: '', model })).rejects.toBeInstanceOf(ProviderError)
    await expect(custom.testKey('secret', { baseUrl: 'not a url', model })).rejects.toThrow(/valid/)
    await expect(
      custom.testKey('secret', { baseUrl: `${baseUrl}?token=leak`, model })
    ).rejects.toThrow(/query string/i)
  })

  it('accepts a pasted full endpoint and normalizes it to the API root', async () => {
    mockFetch.mockResolvedValue(new Response('{}', { status: 200 }))
    await custom.testKey('secret', { baseUrl: `${baseUrl}/chat/completions`, model })
    const [url] = mockFetch.mock.calls[0] as [string]
    expect(url).toBe(`${baseUrl}/models`)
  })

  it('requires a model name', async () => {
    await expect(custom.call('secret', 'payload', 1, undefined, { baseUrl })).rejects.toThrow(/model/i)
  })

  it('does not fall through to a hardcoded fallback model', async () => {
    mockFetch.mockResolvedValue(new Response('busy', { status: 503 }))
    await expect(custom.call('secret', 'payload', 1, undefined, config)).rejects.toMatchObject({
      status: 503
    })
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })
})
