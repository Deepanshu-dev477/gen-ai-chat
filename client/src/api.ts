export type Role = 'user' | 'model'

export interface ChatMessage {
  role: Role
  text: string
}

/**
 * Sends the conversation to the backend and calls `onChunk` with each piece
 * of the streamed reply. Throws an Error with a readable message on failure.
 */
export async function streamChat(
  messages: ChatMessage[],
  onChunk: (text: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
    signal,
  })

  if (!res.ok) {
    let message = `Request failed (${res.status})`
    try {
      const data = await res.json()
      if (data.error) message = data.error
      else if (data.errors) message = JSON.stringify(data.errors)
    } catch {
      if (res.status === 502 || res.status === 504 || res.status === 500)
        message = 'Could not reach the API server. Is it running on port 3000?'
    }
    throw new Error(message)
  }

  if (!res.body) throw new Error('Empty response from server')

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    onChunk(decoder.decode(value, { stream: true }))
  }
  const tail = decoder.decode()
  if (tail) onChunk(tail)
}
