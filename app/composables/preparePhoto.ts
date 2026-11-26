import { photoMaxBytes, photoTypes } from '#shared/types/account'

export const photoAccept = [...photoTypes, 'image/heic', 'image/heif', '.heic', '.heif'].join(',')

export async function preparePhoto(file: File): Promise<File> {
  if (!file.size || file.size > photoMaxBytes) throw new Error('Selecciona una foto de hasta 10 MB.')
  const heic = /\.(heic|heif)$/i.test(file.name) || ['image/heic', 'image/heif'].includes(file.type)
  if (heic) {
    try {
      const { heicTo } = await import('heic-to')
      const converted = await heicTo({ blob: file, type: 'image/jpeg', quality: 0.9 })
      if (!converted || converted.size > photoMaxBytes) throw new Error()
      return new File([converted], file.name.replace(/\.(heic|heif)$/i, '') + '.jpg', { type: 'image/jpeg' })
    } catch {
      throw new Error('No se pudo convertir la foto HEIC. Prueba con una imagen JPEG, PNG o WebP de hasta 10 MB.')
    }
  }
  if (!photoTypes.includes(file.type)) throw new Error('Selecciona una foto JPEG, PNG, WebP o HEIC de hasta 10 MB.')
  return file
}
