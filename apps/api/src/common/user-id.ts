const cuid = /^c[a-z0-9]{24}$/;
const authId = /^[A-Za-z0-9]{32}$/;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function isCuid(id: string) {
  return cuid.test(id);
}

export function isUserId(id: string) {
  return authId.test(id) || isCuid(id) || uuid.test(id);
}
