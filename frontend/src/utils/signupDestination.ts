// Only carry the record ID. The authenticated Keys page fetches its own key data.
export function signupDestination(keyId?: number) {
  return keyId ? { path: '/keys', state: { signupKeyId: keyId } } : '/dashboard'
}
