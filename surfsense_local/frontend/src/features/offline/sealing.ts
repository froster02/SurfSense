export type Sealed = { iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer }

/** `place` is bound in, so one record cannot be passed off as another. */
export async function seal(
  key: CryptoKey,
  place: string,
  value: unknown
): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(place) },
    key,
    new TextEncoder().encode(JSON.stringify(value))
  )
  return { iv, data }
}

/** Throws for another key, another place or a changed byte. */
export async function open<T>(
  key: CryptoKey,
  place: string,
  { iv, data }: Sealed
): Promise<T> {
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(place) },
    key,
    data
  )
  return JSON.parse(new TextDecoder().decode(plain)) as T
}
