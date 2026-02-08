type RewriteSocialMediaPayload = {
  userId: string
  content: string
  platforms: string[]
}

export type PlatformOutput = {
  platform: string
  optimizedContent: string
  flaggedHashtags: string[]
}

export type SocialMediaRewriteResult = {
  outputs: PlatformOutput[]
}

// Use api.coze.com for international, api.coze.cn for China region
const API_BASE = 'https://api.coze.com'
const BOT_ID = '7582050999448289285'

// Polling configuration
const POLL_INTERVAL_MS = 1000
const MAX_POLL_ATTEMPTS = 60 // Max 60 seconds

type ChatStatus = 'in_progress' | 'completed' | 'failed' | 'requires_action'

/**
 * Extract assistant's answer from message list
 */
const extractAnswerFromMessages = (messages: any[]): string => {
  if (!Array.isArray(messages)) return ''
  
  // Find the assistant's answer message
  const answerMsg = messages.find(
    (m: any) => m.role === 'assistant' && m.type === 'answer'
  )
  if (answerMsg?.content) return answerMsg.content
  
  // Fallback: find any assistant message with content
  const assistantMsg = messages.find(
    (m: any) => m.role === 'assistant' && m.content
  )
  if (assistantMsg?.content) return assistantMsg.content
  
  return ''
}

/**
 * Parse the JSON response from Coze agent
 */
const parseOutputs = (rawContent: string): PlatformOutput[] => {
  try {
    // Try to parse the content as JSON
    const parsed = JSON.parse(rawContent)
    if (parsed.outputs && Array.isArray(parsed.outputs)) {
      return parsed.outputs.map((o: any) => ({
        platform: o.platform || '',
        optimizedContent: o.optimizedContent || '',
        flaggedHashtags: Array.isArray(o.flaggedHashtags) ? o.flaggedHashtags : [],
      }))
    }
  } catch {
    // If JSON parsing fails, return raw content as single output
  }
  
  // Fallback: return raw content as single generic output
  return [{
    platform: '通用',
    optimizedContent: rawContent,
    flaggedHashtags: [],
  }]
}

/**
 * Poll chat status until completed
 */
async function pollChatStatus(
  conversationId: string,
  chatId: string,
  apiKey: string
): Promise<{ status: ChatStatus; messages?: any[] }> {
  const url = `${API_BASE}/v3/chat/retrieve?conversation_id=${conversationId}&chat_id=${chatId}`
  
  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
    })

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error')
      throw new Error(`Coze retrieve error: ${response.status} ${errorText}`)
    }

    const data = await response.json()
    const status = data.data?.status as ChatStatus
    
    if (status === 'completed') {
      return { status, messages: data.data?.messages }
    }
    
    if (status === 'failed') {
      const errorMsg = data.data?.last_error?.msg || 'Chat failed'
      throw new Error(`Coze chat failed: ${errorMsg}`)
    }
    
    if (status === 'requires_action') {
      throw new Error('Coze chat requires action (not supported)')
    }

    // Still in progress, wait and retry
    await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS))
  }

  throw new Error('Coze chat timed out')
}

/**
 * Get messages from a completed chat
 */
async function getChatMessages(
  conversationId: string,
  chatId: string,
  apiKey: string
): Promise<any[]> {
  const url = `${API_BASE}/v3/chat/message/list?conversation_id=${conversationId}&chat_id=${chatId}`
  
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
  })

  if (!response.ok) {
    const errorText = await response.text().catch(() => 'Unknown error')
    throw new Error(`Coze message list error: ${response.status} ${errorText}`)
  }

  const data = await response.json()
  return data.data || []
}

export async function rewriteSocialMediaContent({
  userId,
  content,
  platforms,
}: RewriteSocialMediaPayload): Promise<SocialMediaRewriteResult> {
  const apiKey = process.env.COZE_API_KEY
  if (!apiKey) {
    throw new Error('COZE_API_KEY is not configured')
  }

  const platformText = platforms.length > 0 ? platforms.join('、') : '社群平台'
  const userPrompt = `請將以下內容改寫為適合發布在 ${platformText} 的社群貼文，保持原意但語氣更自然、吸引人，可加入適當 emoji 或行動呼籲，但不要添加額外資訊或虛構內容。\n\n${content}`

  // Step 1: Create chat
  const chatUrl = `${API_BASE}/v3/chat`
  const requestBody = {
    bot_id: BOT_ID,
    user_id: userId,
    stream: false,
    auto_save_history: true,
    additional_messages: [
      {
        role: 'user',
        content: userPrompt,
        content_type: 'text',
      },
    ],
  }

  const response = await fetch(chatUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(requestBody),
  })

  if (!response.ok) {
    const errorText = await response.text().catch(() => 'Unknown error')
    throw new Error(`Coze API error: ${response.status} ${errorText}`)
  }

  const chatData = await response.json()
  const conversationId = chatData.data?.conversation_id
  const chatId = chatData.data?.id

  if (!conversationId || !chatId) {
    throw new Error('Coze API did not return conversation_id or chat_id')
  }

  // Step 2: Poll until completed
  const pollResult = await pollChatStatus(conversationId, chatId, apiKey)
  
  // Step 3: Extract answer from poll result or fetch messages
  let rawContent = ''
  
  if (pollResult.messages && pollResult.messages.length > 0) {
    rawContent = extractAnswerFromMessages(pollResult.messages)
  }
  
  // If no answer in poll result, fetch message list
  if (!rawContent) {
    const messages = await getChatMessages(conversationId, chatId, apiKey)
    rawContent = extractAnswerFromMessages(messages)
  }

  if (!rawContent) {
    throw new Error('Coze API returned empty result')
  }

  // Step 4: Parse JSON outputs
  const outputs = parseOutputs(rawContent)

  return { outputs }
}
