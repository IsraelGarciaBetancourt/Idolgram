import type { H3Event } from 'h3'

export function inputError(statusCode: number, message: string) {
  return createError({ statusCode, data: { message } })
}

export function requireAppRequest(event: H3Event) {
  if (getHeader(event, 'x-idolgram-request') !== '1') {
    throw inputError(403, 'La solicitud no está permitida.')
  }
}

export async function readLimitedBody(event: H3Event, maxBytes: number) {
  const request = event.node.req
  if (Number(getHeader(event, 'content-length')) > maxBytes) {
    request.resume()
    throw inputError(413, 'El archivo o la solicitud excede el tamaño permitido.')
  }

  const chunks: Buffer[] = []
  let length = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    length += bytes.byteLength
    if (length > maxBytes) {
      request.resume()
      throw inputError(413, 'El archivo o la solicitud excede el tamaño permitido.')
    }
    chunks.push(bytes)
  }

  return Buffer.concat(chunks, length)
}

export async function readAccountInput(event: H3Event): Promise<Record<string, unknown>> {
  requireAppRequest(event)
  const body = await readLimitedBody(event, 8 * 1024)
  try {
    const data: unknown = JSON.parse(body.toString('utf8'))
    if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>
  } catch {
    // El cuerpo debe contener un objeto JSON.
  }
  throw inputError(400, 'Revisa los datos del formulario.')
}

export function readText(value: unknown, label: string, maxLength: number, required: true): string
export function readText(value: unknown, label: string, maxLength: number, required?: false): string | null
export function readText(value: unknown, label: string, maxLength: number, required = false) {
  const result = typeof value === 'string' ? value.trim() : ''
  if ((value != null && typeof value !== 'string') || result.length > maxLength || (required && !result)) {
    throw inputError(400, `Revisa el campo «${label}». El máximo es de ${maxLength} caracteres.`)
  }
  return result || null
}
