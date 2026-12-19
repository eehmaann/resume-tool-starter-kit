export function resolveJobTitle(postingTitle: string, targetTitle: string) {
  return postingTitle.trim() || targetTitle.trim();
}
