import type { IdolProfile, PhotoPost } from '#shared/types/gallery'

export const demoProfile: IdolProfile = {
  id: '10000000-0000-4000-8000-000000000001',
  username: 'minjae',
  displayName: 'Han Minjae',
  groupName: 'NOVA',
  role: 'Vocalista',
  bio: 'Entre canciones, ensayos y las luces del escenario.',
  avatarUrl: '/media/demo-avatar.webp',
  isOfficial: false,
}

const photos = [
  {
    file: 'escenario',
    altText: 'Minjae canta al micrófono bajo una luz violeta.',
    caption: 'Todavía escucho cómo cantaban desde la última fila.',
    day: '22',
  },
  {
    file: 'retrato',
    altText: 'Retrato de Minjae con una chaqueta negra frente a una pared de concreto.',
    caption: 'Cinco minutos de luz entre un ensayo y el siguiente.',
    day: '20',
  },
  {
    file: 'luces',
    altText: 'Minjae canta bajo luces azules entre confeti.',
    caption: 'Luces azules, confeti y una noche que pasó demasiado rápido.',
    day: '17',
  },
  {
    file: 'ensayo',
    altText: 'Minjae durante un ensayo en un estudio con espejos.',
    caption: 'Una última vez desde el principio.',
    day: '14',
  },
  {
    file: 'ciudad',
    altText: 'Minjae de perfil con las luces de la ciudad al fondo.',
    caption: 'El camino de vuelta después del ensayo.',
    day: '10',
  },
  {
    file: 'backstage',
    altText: 'Un micrófono y unos monitores de oído detrás del escenario.',
    caption: 'Así se ve todo unos segundos antes de salir.',
    day: '08',
  },
]

export const demoPosts: PhotoPost[] = photos.map((photo, index) => ({
  id: `20000000-0000-4000-8000-00000000000${index + 1}`,
  profileId: demoProfile.id,
  imageUrl: `/media/demo-${photo.file}.webp`,
  thumbnailUrl: `/media/demo-${photo.file}-mini.webp`,
  altText: photo.altText,
  caption: photo.caption,
  publishedAt: `2025-11-${photo.day}T18:00:00.000Z`,
}))
