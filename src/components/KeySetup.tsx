import { useState } from 'react'
import { PROVIDERS, ProviderError, type ProviderId } from '../lib/providers'
import * as keyStore from '../lib/keyStore'

interface Props {
  onReady: (providerId: ProviderId) => void
  onBack: () => void
}

export default function KeySetup({ onReady, onBack }: Props) {
  const savedCustom = keyStore.getCustomSettings()
  const [providerId, setProviderId] = useState<ProviderId>('gemini')
  const [key, setKey] = useState(keyStore.getKey() ?? '')
  const [baseUrl, setBaseUrl] = useState(savedCustom.baseUrl)
  const [model, setModel] = useState(savedCustom.model)
  const [testing, setTesting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [canSkipTest, setCanSkipTest] = useState(false)

  const provider = PROVIDERS[providerId]
  const isCustom = providerId === 'custom'
  const normalizedBaseUrl = baseUrl.trim().replace(/\/+$/, '')

  function resetMessage() {
    setMessage(null)
    setCanSkipTest(false)
  }

  function validate(trimmed: string): string | null {
    if (isCustom) {
      if (!/^https:\/\//i.test(baseUrl.trim())) {
        return 'Enter a base URL that starts with https://, for example https://api.fireworks.ai/inference/v1'
      }
      if (!model.trim()) {
        return 'Enter the exact model name from your provider.'
      }
      if (!trimmed) {
        return 'Paste the API key (or token) for this endpoint.'
      }
      return null
    }
    if (trimmed.length < 20) {
      return 'That key looks too short to be valid. Double-check that the whole key was pasted.'
    }
    return null
  }

  function saveAndContinue(trimmed: string) {
    keyStore.setKey(trimmed)
    if (isCustom) {
      keyStore.setCustomSettings({ baseUrl: normalizedBaseUrl, model: model.trim() })
    }
    onReady(providerId)
  }

  async function testAndContinue() {
    const trimmed = key.trim()
    const validation = validate(trimmed)
    if (validation) {
      setMessage(validation)
      return
    }
    if (!isCustom) {
      const otherProvider = (Object.values(PROVIDERS) as (typeof provider)[]).find(
        (p) => p.id !== providerId && p.keyFormat.test(trimmed)
      )
      if (otherProvider) {
        setMessage(
          `That looks like a ${otherProvider.label} key, but ${provider.label} is selected. Switch provider above, or paste the ${provider.label} key.`
        )
        return
      }
    }
    setTesting(true)
    setMessage(null)
    setCanSkipTest(false)
    try {
      const ok = await provider.testKey(
        trimmed,
        isCustom ? { baseUrl: normalizedBaseUrl, model: model.trim() } : undefined
      )
      if (ok) {
        saveAndContinue(trimmed)
      } else {
        setMessage("That key doesn't work. Double-check it and try again.")
      }
    } catch (err) {
      const status = (err as { status?: number }).status
      const customConfigError = isCustom && err instanceof ProviderError && !status
      if (isCustom && !customConfigError) setCanSkipTest(true)
      if (customConfigError) {
        setMessage(err.message)
      } else if (isCustom && (status === 404 || status === 405)) {
        setCanSkipTest(true)
        setMessage(
          "This endpoint doesn't offer a key-test URL (/models). You can save it anyway - the first cleaning run will be the real test."
        )
      } else if (status === 404 || status === 410) {
        setMessage(
          'The AI model this app uses is temporarily unavailable at the provider. This usually fixes itself with an app update - please try again later.'
        )
      } else if (status === 429) {
        setMessage('The free tier is busy right now. Wait a minute and try again.')
      } else if (status === 401 || status === 403) {
        setMessage(
          'The provider rejected the key. Double-check it, and if you restricted it to specific websites, make sure this site is allowed.'
        )
      } else if (status) {
        setMessage(`The provider had a problem (error ${status}). Please try again in a moment.`)
      } else {
        setMessage("Couldn't reach the provider. Check your internet connection and try again.")
      }
    } finally {
      setTesting(false)
    }
  }

  return (
    <section className="card">
      <h2>Connect your AI provider</h2>
      <p className="muted">
        Your key stays in this browser tab's memory. We never send it anywhere except directly to
        the provider you choose. Close the tab and it's forgotten.{' '}
        {isCustom
          ? 'Check your provider for any key or endpoint restrictions you can apply.'
          : "To be extra safe, restrict the key to this website in your provider's console."}
      </p>

      <div className="toolbar">
        {(Object.keys(PROVIDERS) as ProviderId[]).map((id) => (
          <button
            key={id}
            className={id === providerId ? 'primary' : ''}
            onClick={() => {
              setProviderId(id)
              resetMessage()
            }}
          >
            {PROVIDERS[id].label}
          </button>
        ))}
      </div>

      {isCustom ? (
        <>
          <div className="privacy">
            <strong>Before you connect a custom endpoint</strong>
            <p>
              Anything you clean is sent to the address you enter here: names, emails, notes,
              organization and job title. Use a provider you trust, ideally one you already have
              a business relationship with. Plain http is blocked. Your contact file is never
              uploaded to us, and this app still runs entirely in your browser.
            </p>
            <p>
              To make this possible, the app allows calls to any secure https address, not just
              the named providers. That is the tradeoff: the address you enter is a trust
              decision. There are no third-party scripts or analytics on this page. The key, base
              URL and model stay in this tab's memory and are forgotten when you close it.
            </p>
          </div>
          <details>
            <summary>What do I enter for a custom provider?</summary>
            <ol className="steps">
              <li>
                <strong>Base URL</strong> - the OpenAI-compatible API root, for example{' '}
                <code>https://api.fireworks.ai/inference/v1</code>.
              </li>
              <li>
                <strong>Model</strong> - the exact model ID from that provider, for example{' '}
                <code>accounts/fireworks/models/your-model</code>.
              </li>
              <li>
                <strong>API key</strong> - the token the provider issued to you.
              </li>
            </ol>
            <p className="muted">
              The app calls <code>{normalizedBaseUrl || 'https://your-endpoint/v1'}/chat/completions</code>{' '}
              using a standard chat-completions request. If the provider does not offer a{' '}
              <code>/models</code> check, use "Save without testing" - the first cleaning run is
              the real test.
            </p>
          </details>
        </>
      ) : (
        <>
          <details>
            <summary>How do I get a free {provider.label} key?</summary>
            <ol className="steps">
              <li>
                Open{' '}
                <a href={provider.keyUrl} target="_blank" rel="noreferrer">
                  {provider.keyUrl}
                </a>{' '}
                and sign in with your account.
              </li>
              <li>Create a new API key (the free tier is enough for thousands of contacts).</li>
              <li>Copy the key and paste it below.</li>
            </ol>
          </details>
          <details>
            <summary>How do I restrict my key to this site?</summary>
            <p className="muted">
              In your provider's key settings, you can restrict the key to specific websites. This
              app runs entirely in your browser, so restricting it here adds a second lock: even if
              someone saw the key, it would only work from this website.
            </p>
          </details>
        </>
      )}

      {isCustom && (
        <>
          <p>
            <label htmlFor="baseurl">
              <strong>Base URL</strong>
            </label>
            <input
              id="baseurl"
              type="url"
              autoComplete="off"
              placeholder="https://api.fireworks.ai/inference/v1"
              value={baseUrl}
              onChange={(e) => {
                setBaseUrl(e.target.value)
                resetMessage()
              }}
            />
          </p>
          <p>
            <label htmlFor="model">
              <strong>Model name</strong>
            </label>
            <input
              id="model"
              type="text"
              autoComplete="off"
              placeholder="accounts/fireworks/models/your-model"
              value={model}
              onChange={(e) => {
                setModel(e.target.value)
                resetMessage()
              }}
            />
          </p>
        </>
      )}

      <p>
        <label htmlFor="apikey">
          <strong>{isCustom ? 'API key or token' : `${provider.label} API key`}</strong>
        </label>
        <input
          id="apikey"
          type="password"
          autoComplete="off"
          placeholder="Paste your key here"
          value={key}
          onChange={(e) => {
            setKey(e.target.value)
            resetMessage()
          }}
        />
      </p>
      {message && <p className="badge warn" style={{ padding: '0.5rem 0.75rem' }}>{message}</p>}

      <div className="toolbar">
        <button className="primary" disabled={testing || !key.trim()} onClick={() => void testAndContinue()}>
          {testing ? 'Testing key…' : 'Test & continue'}
        </button>
        {canSkipTest && (
          <button onClick={() => saveAndContinue(key.trim())}>Save without testing</button>
        )}
        <button onClick={onBack}>Back</button>
      </div>
    </section>
  )
}
