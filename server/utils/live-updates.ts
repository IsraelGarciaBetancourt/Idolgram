import type { Peer } from 'crossws'
import type { DatabaseSync } from 'node:sqlite'
import type { LivePostUpdate } from '#shared/types/live'

export const livePeers = new Set<Peer>()

export function commentCount(db: DatabaseSync, postId: string) {
  const row = db.prepare('SELECT COUNT(*) AS total FROM post_comments WHERE post_id = ?').get(postId)!
  return Number(row.total)
}

export function broadcastUpdate(update: LivePostUpdate) {
  const message = JSON.stringify(update)
  for (const peer of livePeers) {
    try {
      peer.send(message)
    } catch {
      livePeers.delete(peer)
    }
  }
}
