import "server-only";

import { lookup } from "node:dns/promises";
import { htmlToText, isBlockedHost, isPublicPostingUrl } from "@/rules/read-posting";

const unreadable = "This site doesn't let me read the posting. Could you paste the text or upload it instead? Your link is kept with the resume.";

export async function readJobLink(value: string) {
  const url = value.trim();

  if (!isPublicPostingUrl(url)) {
    return { ok: false as const, message: "That link doesn't look like a public web page. Paste the posting text instead." };
  }

  let current = new URL(url);

  try {
    for (let hop = 0; hop < 4; hop += 1) {
      if (await resolvesToPrivate(current.hostname)) {
        return { ok: false as const, message: unreadable };
      }

      const response = await fetch(current, {
        redirect: "manual",
        headers: { "User-Agent": "ResumeTool/1.0" },
        signal: AbortSignal.timeout(8_000),
      });
      const location = response.headers.get("location");

      if (location && response.status >= 300 && response.status < 400) {
        current = new URL(location, current);
        if (!isPublicPostingUrl(current.toString())) {
          return { ok: false as const, message: unreadable };
        }
        continue;
      }

      if (!response.ok) {
        return { ok: false as const, message: unreadable };
      }

      const html = await response.text();
      return { ok: true as const, url: current.toString(), text: htmlToText(html).slice(0, 80_000) };
    }
  } catch {
    return { ok: false as const, message: unreadable };
  }

  return { ok: false as const, message: unreadable };
}

async function resolvesToPrivate(hostname: string) {
  if (isBlockedHost(hostname)) {
    return true;
  }

  try {
    const addresses = await lookup(hostname, { all: true });
    return addresses.some((item) => isBlockedHost(item.address));
  } catch {
    return true;
  }
}
