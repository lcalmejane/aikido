export function frontmatterDescription(text) {
  const frontmatter = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1] ?? '';
  const raw = frontmatter.match(/^description:[ \t]*(.+)$/m)?.[1]?.trim();
  if (!raw) return { frontmatter, description: null, status: 'missing' };
  if (/^[>|][+-]?\d?$/.test(raw)) return { frontmatter, description: null, status: 'multiline-not-parsed' };
  let description = raw;
  if (raw.startsWith('"')) description = JSON.parse(raw);
  else if (raw.startsWith("'") && raw.endsWith("'")) description = raw.slice(1, -1).replaceAll("''", "'");
  return { frontmatter, description, status: 'parsed' };
}
