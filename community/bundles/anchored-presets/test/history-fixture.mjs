import { history } from '../history.mjs'

export const meshfinHistory = {
  read: session => session.events.reduce(history.apply, history.init()),
}
