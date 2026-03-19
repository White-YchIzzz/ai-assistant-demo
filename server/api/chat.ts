export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const { message, messages } = body

  const config = useRuntimeConfig(event)
  const apiKey = config.deepseek.apiKey

  if (!apiKey) {
    throw createError({
      statusCode: 500,
      statusMessage: 'DEEPSEEK_API_KEY not configured'
    })
  }

  try {
    const response = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [
          {
            role: 'system',
            content: 'You are a helpful AI assistant.'
          },
          ...messages.map((msg: any) => ({
            role: msg.role === 'user' ? 'user' : 'assistant',
            content: msg.content
          }))
        ],
        stream: true,
        temperature: 0.7
      })
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error('DeepSeek API error response:', errorText)
      
      let errorMessage = errorText
      try {
        const errorJson = JSON.parse(errorText)
        errorMessage = errorJson.error?.message || errorJson.message || errorText
      } catch (e) {
        // 如果不是 JSON，使用原始错误文本
      }
      
      throw createError({
        statusCode: response.status,
        statusMessage: `DeepSeek API Error: ${errorMessage}`
      })
    }

    const reader = response.body?.getReader()
    const encoder = new TextEncoder()

    if (!reader) {
      throw createError({
        statusCode: 500,
        statusMessage: 'Failed to get response reader'
      })
    }

    const stream = new ReadableStream({
      async start(controller) {
        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break

            const chunk = decoder.decode(value, { stream: true })
            const lines = chunk.split('\n')

            for (const line of lines) {
              if (line.startsWith('data: ')) {
                const data = line.slice(6)
                if (data === '[DONE]') {
                  controller.close()
                  return
                }

                try {
                  const parsed = JSON.parse(data)
                  const content = parsed.choices?.[0]?.delta?.content
                  if (content) {
                    controller.enqueue(encoder.encode(content))
                  }
                } catch (e) {
                  console.error('Error parsing SSE data:', e)
                }
              }
            }
          }
        } catch (error) {
          console.error('Stream error:', error)
          controller.error(error)
        } finally {
          reader.releaseLock()
        }
      }
    })

    return sendStream(event, stream)
  } catch (error) {
    console.error('DeepSeek API error:', error)
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Unknown error'
    })
  }
})

const decoder = new TextDecoder()
