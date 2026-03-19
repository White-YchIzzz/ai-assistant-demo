<template>
  <div class="space-y-4">
    <div
      v-for="(message, index) in messages"
      :key="index"
      :class="[
        'flex',
        message.role === 'user' ? 'justify-end' : 'justify-start'
      ]"
    >
      <div
        :class="[
          'max-w-[85%] md:max-w-[75%] rounded-2xl p-4 md:p-6 shadow-lg',
          message.role === 'user'
            ? 'bg-blue-600 text-white rounded-br-md'
            : 'bg-white/10 backdrop-blur-sm text-white rounded-bl-md border border-white/20'
        ]"
      >
        <div class="flex items-center gap-2 mb-2">
          <div
            :class="[
              'w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold',
              message.role === 'user' ? 'bg-blue-500' : 'bg-purple-500'
            ]"
          >
            {{ message.role === 'user' ? 'U' : 'AI' }}
          </div>
          <span class="text-sm font-semibold opacity-90">
            {{ message.role === 'user' ? 'You' : 'AI Assistant' }}
          </span>
        </div>
        
        <div v-if="message.role === 'ai'" class="prose prose-invert max-w-none">
          <div v-html="highlightCode(message.content)"></div>
        </div>
        <div v-else class="whitespace-pre-wrap">
          {{ message.content }}
        </div>
      </div>
    </div>

    <div class="mt-8 bg-white/10 backdrop-blur-sm rounded-2xl p-4 border border-white/20">
      <div class="flex gap-3">
        <input
          v-model="inputMessage"
          type="text"
          placeholder="输入你的消息..."
          class="flex-1 bg-white/10 text-white placeholder-white/50 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-purple-500 border border-white/20"
          :disabled="isLoading"
          @keypress.enter="sendMessage"
        />
        <button
          @click="sendMessage"
          :disabled="isLoading"
          :class="[
            'px-6 py-3 rounded-xl font-semibold transition-all duration-200',
            isLoading
              ? 'bg-purple-400 cursor-not-allowed'
              : 'bg-purple-600 hover:bg-purple-700 hover:scale-105 active:scale-95'
          ]"
        >
          {{ isLoading ? '发送中...' : '发送' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { createHighlighter } from 'shiki'

const messages = ref([
  {
    role: 'ai',
    content: '你好！我是 AI 助手。我可以帮你解答问题、编写代码等。有什么我可以帮助你的吗？'
  }
])

const inputMessage = ref('')
const highlighter = ref(null)
const isLoading = ref(false)

const initHighlighter = async () => {
  highlighter.value = await createHighlighter({
    themes: ['github-dark'],
    langs: ['javascript', 'typescript', 'python', 'vue', 'css', 'html', 'bash']
  })
}

const highlightCode = (content) => {
  if (!highlighter.value) return content
  
  const codeBlockRegex = /```(\w+)?\n([\s\S]*?)```/g
  return content.replace(codeBlockRegex, (match, lang, code) => {
    const language = lang || 'javascript'
    try {
      const html = highlighter.value.codeToHtml(code.trim(), {
        lang: language,
        theme: 'github-dark'
      })
      return html
    } catch (e) {
      return `<pre class="bg-gray-800 p-4 rounded-lg overflow-x-auto"><code class="text-green-400">${code.trim()}</code></pre>`
    }
  })
}

const sendMessage = async () => {
  if (!inputMessage.value.trim() || isLoading.value) return
  
  const userMessage = inputMessage.value
  inputMessage.value = ''
  
  messages.value.push({
    role: 'user',
    content: userMessage
  })
  
  const aiMessageIndex = messages.value.length
  messages.value.push({
    role: 'ai',
    content: ''
  })
  
  isLoading.value = true
  
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: userMessage,
        messages: messages.value.slice(0, -1)
      })
    })
    
    if (!response.ok) {
      const errorText = await response.text()
      console.error('API error response:', errorText)
      
      let errorMessage = '请求失败'
      try {
        const errorJson = JSON.parse(errorText)
        errorMessage = errorJson.statusMessage || errorJson.message || errorText
      } catch (e) {
        errorMessage = errorText || `HTTP ${response.status}`
      }
      
      throw new Error(errorMessage)
    }
    
    const reader = response.body?.getReader()
    const decoder = new TextDecoder()
    
    if (!reader) {
      throw new Error('无法读取响应')
    }
    
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      
      const chunk = decoder.decode(value, { stream: true })
      messages.value[aiMessageIndex].content += chunk
    }
  } catch (error) {
    console.error('Error sending message:', error)
    messages.value[aiMessageIndex].content = `抱歉，发生了错误：${error.message}`
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  initHighlighter()
})
</script>

<style scoped>
.prose :deep(pre) {
  background-color: #1e1e1e;
  border-radius: 0.5rem;
  padding: 1rem;
  overflow-x: auto;
  margin: 1rem 0;
}

.prose :deep(code) {
  font-family: 'Consolas', 'Monaco', 'Courier New', monospace;
  font-size: 0.875rem;
  line-height: 1.5;
}
</style>
