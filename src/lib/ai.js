/**
 * Local offline AI stub — offline replacement for server-side AI endpoint.
 * Preserves `ai.run`, `ai.stream`, and `ai.chat` exports so callers never
 * hang or make external network requests, returning a clear Arabic message.
 */

const OFFLINE_MESSAGE = 'ميزة التحليل الذكي غير مفعّلة في الوضع المحلي — يمكنك إدخال البيانات يدوياً'

function offlineError() {
  const err = new Error(OFFLINE_MESSAGE)
  err.say = OFFLINE_MESSAGE
  err.code = 'OFFLINE_UNSUPPORTED'
  return err
}

export const ai = {
  async run() {
    throw offlineError()
  },

  async stream() {
    throw offlineError()
  },

  async chat() {
    throw offlineError()
  },
}

export default ai
