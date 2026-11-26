import { inputError } from './request-input'

export async function readPhotoBytes(photo: File) {
  const bytes = Buffer.from(await photo.arrayBuffer())
  const jpeg = bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  const webp = bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
  if (!jpeg && !png && !webp) throw inputError(415, 'Selecciona una foto JPEG, PNG o WebP.')
  return bytes
}
