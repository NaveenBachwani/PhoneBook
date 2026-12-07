let inMemoryKey: string | null = null
let customBaseUrl = ''
let customModel = ''

export const setKey = (k: string) => {
  inMemoryKey = k
}

export const getKey = () => inMemoryKey

export const setCustomSettings = (settings: { baseUrl: string; model: string }) => {
  customBaseUrl = settings.baseUrl
  customModel = settings.model
}

export const getCustomSettings = () => ({ baseUrl: customBaseUrl, model: customModel })

export const clearKey = () => {
  inMemoryKey = null
  customBaseUrl = ''
  customModel = ''
}
