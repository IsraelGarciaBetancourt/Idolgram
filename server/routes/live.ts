import { defineWebSocketHandler } from 'h3'
import { livePeers } from '../utils/live-updates'

export default defineWebSocketHandler({
  open(peer) {
    livePeers.add(peer)
  },
  close(peer) {
    livePeers.delete(peer)
  },
  error(peer) {
    livePeers.delete(peer)
  },
})
