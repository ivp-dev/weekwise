/**
 * Whether a page is being rendered for llms.txt, llms-full.txt or llms-small.txt
 * (starlight-llms-txt). Those render without the React renderer, and a live demo says
 * nothing as text, so demos leave themselves out there.
 */
export function isLlmsRender(url: URL): boolean {
  return /\/llms(-[\w-]+)?\.txt$/.test(url.pathname);
}
