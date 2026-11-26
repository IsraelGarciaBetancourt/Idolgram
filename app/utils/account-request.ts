export const accountHeaders = { 'x-idolgram-request': '1' }

export function accountErrorMessage(error: unknown, fallback: string) {
  const response = error as { data?: { data?: { message?: string } } } | null
  return response?.data?.data?.message ?? fallback
}
