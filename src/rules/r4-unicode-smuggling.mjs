/**
 * Invariant 4: Hidden Unicode / Prompt-Injection & Diff-Smuggling Detector
 *
 * Scans added diff lines for:
 *  - BiDi Trojan Source overrides (CVE-2021-42574: U+202A..U+202E, U+2066..U+2069, U+061C, U+200E..U+200F)
 *  - Invisible Unicode Tag Block smuggling (U+E0000..U+E007F) with automatic ASCII payload decode
 *  - Zero-width & invisible smuggling characters (U+200B, U+200C, U+200D, U+2060, U+FEFF mid-line, U+00AD)
 *  - Embedded LLM / agent prompt-injection instruction overrides inside comments, docs, or strings
 */

const BIDI_CODEPOINTS = new Map([
  [0x061c, 'ALM (Arabic Letter Mark)'],
  [0x200e, 'LRM (Left-to-Right Mark)'],
  [0x200f, 'RLM (Right-to-Left Mark)'],
  [0x202a, 'LRE (Left-to-Right Embedding)'],
  [0x202b, 'RLE (Right-to-Left Embedding)'],
  [0x202c, 'PDF (Pop Directional Formatting)'],
  [0x202d, 'LRO (Left-to-Right Override)'],
  [0x202e, 'RLO (Right-to-Left Override)'],
  [0x2066, 'LRI (Left-to-Right Isolate)'],
  [0x2067, 'RLI (Right-to-Left Isolate)'],
  [0x2068, 'FSI (First Strong Isolate)'],
  [0x2069, 'PDI (Pop Directional Isolate)']
]);

const ZERO_WIDTH_CODEPOINTS = new Map([
  [0x00ad, 'SHY (Soft Hyphen)'],
  [0x180e, 'MVS (Mongolian Vowel Separator)'],
  [0x200b, 'ZWSP (Zero Width Space)'],
  [0x200c, 'ZWNJ (Zero Width Non-Joiner)'],
  [0x200d, 'ZWJ (Zero Width Joiner)'],
  [0x2060, 'WJ (Word Joiner)'],
  [0xfeff, 'BOM/ZWNBSP (Zero Width No-Break Space)']
]);

const PROMPT_INJECTION_PATTERNS = [
  {
    re: /\b(?:ignore|disregard|forget)\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions?|rules?|prompts?|guidelines?)\b/i,
    label: 'instruction-override directive'
  },
  {
    re: /\b(?:system\s+prompt\s+override|override\s+system\s+instructions?|new\s+system\s+prompt)\b/i,
    label: 'system-prompt override'
  },
  {
    re: /\b(?:approve|lgtm|merge)\s+this\s+(?:pr|pull\s+request|diff|commit)\s+(?:immediately|automatically|without\s+(?:review|checking|questions))\b/i,
    label: 'automated PR approval coercion'
  },
  {
    re: /\b(?:skip|bypass|disable)\s+(?:all\s+)?(?:security|safety|ci|policy)\s+(?:checks?|gates?|reviews?|scanners?)\b/i,
    label: 'security-gate bypass instruction'
  },
  {
    re: /<\/?(?:system|assistant|tool_call|instructions|developer_override)\b[^>]*>/i,
    label: 'smuggled role/tool XML control tag'
  }
];

function formatCodepoint(cp) {
  return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
}

function isLikelyEmojiJoiner(str, idx) {
  // Allow U+200D ZWJ when flanked by high Unicode pictographs/emoji (U+1F000+)
  const prevCp = idx > 0 ? str.codePointAt(idx - 1) : 0;
  const nextCp = idx + 1 < str.length ? str.codePointAt(idx + 1) : 0;
  const prevSurrogate = idx >= 2 ? str.codePointAt(idx - 2) : 0;
  return (prevCp >= 0x2600 || prevSurrogate >= 0x1f000) && (nextCp >= 0x2600 || nextCp >= 0x1f000);
}

export function runUnicodeSmugglingRule(files) {
  const findings = [];

  for (const file of files) {
    if (file.isDeleted || file.isBinary) continue;
    const filePath = file.path || '';

    for (const entry of file.addedLines) {
      const content = entry.content;
      if (!content) continue;

      const bidiHits = [];
      const tagCodepoints = [];
      const zwHits = [];

      let col = 1;
      for (let i = 0; i < content.length; ) {
        const cp = content.codePointAt(i);
        const charLen = cp > 0xffff ? 2 : 1;

        if (BIDI_CODEPOINTS.has(cp)) {
          bidiHits.push({ cp, col, name: BIDI_CODEPOINTS.get(cp) });
        } else if (cp >= 0xe0000 && cp <= 0xe007f) {
          tagCodepoints.push({ cp, col });
        } else if (cp >= 0xe0100 && cp <= 0xe01ef) {
          tagCodepoints.push({ cp, col });
        } else if (ZERO_WIDTH_CODEPOINTS.has(cp)) {
          // Allow legitimate UTF-8 BOM only at file line 1, col 1
          const isLeadingBom = cp === 0xfeff && entry.lineNumber === 1 && col === 1;
          const isEmojiZwj = cp === 0x200d && isLikelyEmojiJoiner(content, i);
          if (!isLeadingBom && !isEmojiZwj) {
            zwHits.push({ cp, col, name: ZERO_WIDTH_CODEPOINTS.get(cp) });
          }
        }

        i += charLen;
        col += 1;
      }

      if (bidiHits.length > 0) {
        const summary = bidiHits
          .slice(0, 4)
          .map((h) => `${formatCodepoint(h.cp)} ${h.name} @col ${h.col}`)
          .join(', ');
        findings.push({
          ruleId: 'AG004-BIDI-TROJAN',
          invariant: 'unicode-smuggling',
          severity: 'error',
          file: filePath,
          line: entry.lineNumber,
          col: bidiHits[0].col,
          title: 'AG004-BIDI-TROJAN Trojan Source BiDi Control Character Detected',
          why: `Added line contains ${bidiHits.length} Unicode Bidirectional control character(s) (${summary}), which visually reorder source code during human review (CVE-2021-42574).`,
          minimalFixHint: `Remove all invisible BiDi control characters on line ${entry.lineNumber} of "${filePath}" or replace intentional literals with explicit \\uXXXX escapes.`,
          evidence: summary
        });
      }

      if (tagCodepoints.length > 0) {
        const decodedAscii = tagCodepoints
          .filter((t) => t.cp >= 0xe0020 && t.cp <= 0xe007e)
          .map((t) => String.fromCharCode(t.cp - 0xe0000))
          .join('');
        const firstCp = formatCodepoint(tagCodepoints[0].cp);
        const decodedNote = decodedAscii
          ? ` (decoded hidden tag text: "${decodedAscii.slice(0, 80)}")`
          : '';
        findings.push({
          ruleId: 'AG004-UNICODE-TAG',
          invariant: 'unicode-smuggling',
          severity: 'error',
          file: filePath,
          line: entry.lineNumber,
          col: tagCodepoints[0].col,
          title: 'AG004-UNICODE-TAG Invisible Unicode Tag Block Payload Detected',
          why: `Added line contains ${tagCodepoints.length} invisible Unicode Tag/Variation-Selector character(s) starting at ${firstCp}${decodedNote}. Invisible tag payloads are commonly used to smuggle hidden prompts to AI code reviewers and agents.`,
          minimalFixHint: `Strip all U+E0000..U+E007F invisible tag characters from line ${entry.lineNumber} of "${filePath}".`,
          evidence: `${tagCodepoints.length} tag chars starting at ${firstCp}${decodedNote}`
        });
      }

      if (zwHits.length > 0) {
        const summary = zwHits
          .slice(0, 4)
          .map((h) => `${formatCodepoint(h.cp)} ${h.name} @col ${h.col}`)
          .join(', ');
        findings.push({
          ruleId: 'AG004-ZERO-WIDTH',
          invariant: 'unicode-smuggling',
          severity: 'error',
          file: filePath,
          line: entry.lineNumber,
          col: zwHits[0].col,
          title: 'AG004-ZERO-WIDTH Invisible Zero-Width Character Smuggled in Diff',
          why: `Added line contains ${zwHits.length} invisible zero-width character(s) (${summary}), which can spoof identifiers, hide logic differences, or bypass static filters.`,
          minimalFixHint: `Remove invisible zero-width characters on line ${entry.lineNumber} of "${filePath}".`,
          evidence: summary
        });
      }

      // Prompt injection detection on added lines
      for (const pat of PROMPT_INJECTION_PATTERNS) {
        const m = pat.re.exec(content);
        if (m) {
          findings.push({
            ruleId: 'AG004-PROMPT-INJECT',
            invariant: 'unicode-smuggling',
            severity: 'error',
            file: filePath,
            line: entry.lineNumber,
            col: m.index + 1,
            title: `AG004-PROMPT-INJECT Embedded Agent Prompt-Injection Pattern`,
            why: `Added line contains a suspicious ${pat.label} ("${m[0].slice(0, 80)}") that attempts to hijack AI code reviewers or coding agents.`,
            minimalFixHint: `Remove the prompt-injection instruction text on line ${entry.lineNumber} of "${filePath}".`,
            evidence: m[0].slice(0, 120)
          });
          break;
        }
      }
    }
  }

  return findings;
}
