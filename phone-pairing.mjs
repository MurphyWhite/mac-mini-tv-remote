import {createHmac, randomBytes, randomInt, timingSafeEqual} from 'node:crypto'

function sign(payload,key) {
  return createHmac('sha256',key).update(payload).digest('base64url')
}

export function authorized(token,key,now=Date.now()) {
  if (token === key) return true // Existing phones use the local pairing key.
  const parts = /^phone\.([0-9]{13})\.([\w-]{24})\.([\w-]{43})$/.exec(token)
  if (!parts || Number(parts[1])<=now) return false
  const expected = sign('phone.'+parts[1]+'.'+parts[2],key)
  return timingSafeEqual(Buffer.from(expected),Buffer.from(parts[3]))
}

export function createPairing() {
  let current
  return {
    issue(key) {
      const ticket = randomBytes(24).toString('base64url')
      const pin = String(randomInt(100000000)).padStart(8,'0')
      const expires = Date.now()+120000
      current = {ticket,pin,expires,key,attempts:5}
      return {ticket,pin,expires}
    },
    cancel() { current = undefined },
    exchange(input,key,now=Date.now()) {
      if (!current || current.expires<=now || current.key!==key) return null
      if (input!==current.ticket) {
        if (!/^\d{8}$/.test(input) || current.attempts<=0) return null
        current.attempts--
        if (input!==current.pin) return null
      }
      current = undefined
      const payload = ['phone',now+90*86400000,randomBytes(18).toString('base64url')].join('.')
      return payload+'.'+sign(payload,key)
    }
  }
}
