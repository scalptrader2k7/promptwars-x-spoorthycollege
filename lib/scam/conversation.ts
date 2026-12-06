/** Conservative transcript recognition. All offsets are original UTF-16 offsets. */
export type ConversationTurn = { id: string; order: number; speaker: string; timestamp: string | null; start: number; end: number };
export function recognizeConversation(content: string): ConversationTurn[] {
  const starts: Omit<ConversationTurn, "end">[] = [];
  let offset = 0;
  let format: "label" | "whatsapp" | undefined;
  for (const line of content.split(/(?<=\n)/u)) {
    const raw = line.replace(/[\r\n]+$/u, "");
    const whatsapp = /^(?:\[([^\]\r\n]{3,60})\]|(\d{1,4}[/.\-]\d{1,2}[/.\-]\d{1,4},?\s+\d{1,2}:\d{2}(?:\s?[APap][Mm])?)\s+-)\s*([^:\r\n]{1,60}):\s*(\S.*)?$/u.exec(raw);
    const label = /^([\p{L}\p{N}][\p{L}\p{N} ._'’()\-]{0,59}):\s*(\S.*)?$/u.exec(raw);
    const speaker = whatsapp?.[3] ?? label?.[1];
    const kind = whatsapp ? "whatsapp" : "label";
    if (speaker) {
      if (whatsapp && !/\d{1,2}:\d{2}/u.test(whatsapp[1] ?? whatsapp[2] ?? "")) return [];
      // Reject prose headers, URLs and mixed transcript formats instead of guessing.
      if (/^(?:https?|note|subject|warning|urgent|summary|message|time)$/iu.test(speaker) || (format && format !== kind)) return [];
      format = kind;
      starts.push({ id: `turn:${starts.length + 1}`, order: starts.length + 1, speaker: speaker.trim(), timestamp: whatsapp ? whatsapp[1] ?? whatsapp[2] ?? null : null, start: offset });
    } else if (raw.trim() && !starts.length) return [];
    offset += line.length;
  }
  if (starts.length < 2 || starts.length > 100 || new Set(starts.map(t => t.speaker)).size < 2) return [];
  return starts.map((turn, i) => ({ ...turn, end: starts[i + 1]?.start ?? content.length }));
}
