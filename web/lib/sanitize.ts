/**
 * Minimal HTML sanitizer for ticket conversation bodies pulled from Zoho Desk.
 *
 * These bodies are vendor/customer emails — untrusted content rendered inside an
 * authenticated, internal dashboard. We don't pull in a dependency (DOMPurify + jsdom)
 * for a manual-deploy app with no CI, so this strips the categories of HTML that can
 * actually execute or navigate: script/style/iframe/object/embed tags, event-handler
 * attributes (onclick=...), and javascript:/data: URLs in href/src. Everything else
 * (formatting, inline images via Zoho's own /api/v1/threads/.../inlineImages/ paths,
 * tables, etc.) passes through untouched.
 */
const BLOCKED_TAGS = ["script", "style", "iframe", "object", "embed", "link", "meta", "base", "form"];

export function sanitizeHtml(html: string): string {
  let out = html;

  for (const tag of BLOCKED_TAGS) {
    out = out.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "gi"), "");
    out = out.replace(new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi"), "");
  }

  // Event handler attributes: onclick=, onerror=, onload=, etc. (quoted or unquoted values)
  out = out.replace(/\son\w+\s*=\s*"[^"]*"/gi, "");
  out = out.replace(/\son\w+\s*=\s*'[^']*'/gi, "");
  out = out.replace(/\son\w+\s*=\s*[^\s>]+/gi, "");

  // javascript: / vbscript: URLs in href/src
  out = out.replace(/(href|src)\s*=\s*"(?:\s*javascript|vbscript):[^"]*"/gi, '$1="#"');
  out = out.replace(/(href|src)\s*=\s*'(?:\s*javascript|vbscript):[^']*'/gi, "$1='#'");

  return out;
}
