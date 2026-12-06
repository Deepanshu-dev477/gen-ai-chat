import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { streamChat, type ChatMessage } from './api'
import './App.css'

const SUGGESTIONS = [
  'Explain how streaming responses work',
  'Write a haiku about TypeScript',
  'Give me 3 ideas for a weekend project',
]

function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages])

  async function send(text: string) {
    const prompt = text.trim()
    if (!prompt || loading) return

    const history: ChatMessage[] = [...messages, { role: 'user', text: prompt }]
    // Add the user message plus an empty model message that fills in as chunks arrive
    setMessages([...history, { role: 'model', text: '' }])
    setInput('')
    setError(null)
    setLoading(true)

    const controller = new AbortController()
    abortRef.current = controller

    try {
      await streamChat(
        history,
        (chunk) =>
          setMessages((prev) => {
            const next = [...prev]
            const last = next[next.length - 1]
            next[next.length - 1] = { ...last, text: last.text + chunk }
            return next
          }),
        controller.signal,
      )
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setError((err as Error).message)
    } finally {
      // Drop the model bubble if nothing came back, so history stays valid
      setMessages((prev) => {
        const last = prev[prev.length - 1]
        return last?.role === 'model' && !last.text ? prev.slice(0, -1) : prev
      })
      setLoading(false)
      abortRef.current = null
      inputRef.current?.focus()
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    send(input)
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send(input)
    }
  }

  function newChat() {
    abortRef.current?.abort()
    setMessages([])
    setError(null)
    inputRef.current?.focus()
  }

  return (
    <div className="chat">
      <header className="chat-header">
        <h1>Gen AI Chat</h1>
        <button className="ghost" onClick={newChat} disabled={!messages.length && !loading}>
          New chat
        </button>
      </header>

      <main className="chat-body">
        {messages.length === 0 ? (
          <div className="empty">
            <h2>How can I help?</h2>
            <div className="suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="messages">
            {messages.map((m, i) => (
              <li key={i} className={`msg ${m.role}`}>
                <div className="bubble">
                  {m.text || (loading && i === messages.length - 1 ? <span className="typing" aria-label="Thinking"><span /><span /><span /></span> : null)}
                </div>
              </li>
            ))}
          </ul>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <div ref={bottomRef} />
      </main>

      <form className="composer" onSubmit={handleSubmit}>
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Send a message…  (Shift+Enter for a new line)"
          rows={1}
          maxLength={5000}
          autoFocus
        />
        {loading ? (
          <button type="button" onClick={() => abortRef.current?.abort()}>
            Stop
          </button>
        ) : (
          <button type="submit" disabled={!input.trim()}>
            Send
          </button>
        )}
      </form>
    </div>
  )
}

export default App
