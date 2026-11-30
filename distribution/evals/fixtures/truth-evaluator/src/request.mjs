export const timeoutSeconds = 45;

export function createRequest(url) {
  return { url, timeoutSeconds };
}
