/**
 * Deterministic Unified Git Diff Parser (zero external dependencies).
 * Supports standard `git diff` output: additions, deletions, renames, binary files,
 * multi-hunk files, and accurate 1-based line numbers in both old and new files.
 */

export function normalizeDiffPath(rawPath) {
  if (!rawPath || rawPath === '/dev/null') return null;
  let cleaned = rawPath.trim();
  // Strip surrounding quotes git emits for paths containing spaces or escapes
  if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
    cleaned = cleaned.slice(1, -1);
  }
  if (cleaned.startsWith('a/') || cleaned.startsWith('b/')) {
    cleaned = cleaned.slice(2);
  }
  return cleaned.replace(/\\/g, '/');
}

export function parseUnifiedDiff(diffText) {
  if (!diffText || typeof diffText !== 'string') {
    return [];
  }

  const lines = diffText.replace(/\r\n/g, '\n').split('\n');
  const files = [];
  let currentFile = null;
  let currentHunk = null;
  let oldLine = 0;
  let newLine = 0;

  const pushCurrentFile = () => {
    if (currentFile) {
      files.push(currentFile);
      currentFile = null;
      currentHunk = null;
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    // New git diff file section
    if (line.startsWith('diff --git ')) {
      pushCurrentFile();
      const match = /^diff --git (?:"?a\/(.+?)"?|a\/(\S+)) (?:"?b\/(.+?)"?|b\/(\S+))$/.exec(line);
      const oldPath = match ? (match[1] || match[2]) : null;
      const newPath = match ? (match[3] || match[4]) : null;
      currentFile = {
        oldPath: oldPath ? oldPath.replace(/\\/g, '/') : null,
        newPath: newPath ? newPath.replace(/\\/g, '/') : null,
        path: (newPath || oldPath || '').replace(/\\/g, '/'),
        isNew: false,
        isDeleted: false,
        isRenamed: false,
        isBinary: false,
        hunks: [],
        addedLines: [],
        removedLines: []
      };
      continue;
    }

    // Support unified diff without `diff --git` header (e.g., `diff -u`)
    if (!currentFile && line.startsWith('--- ')) {
      const oldPath = normalizeDiffPath(line.slice(4).split('\t')[0]);
      currentFile = {
        oldPath,
        newPath: null,
        path: oldPath || '',
        isNew: oldPath === null,
        isDeleted: false,
        isRenamed: false,
        isBinary: false,
        hunks: [],
        addedLines: [],
        removedLines: []
      };
      continue;
    }

    if (!currentFile) continue;

    if (line.startsWith('new file mode ')) {
      currentFile.isNew = true;
      continue;
    }
    if (line.startsWith('deleted file mode ')) {
      currentFile.isDeleted = true;
      continue;
    }
    if (line.startsWith('rename from ')) {
      currentFile.isRenamed = true;
      currentFile.oldPath = line.slice('rename from '.length).trim().replace(/\\/g, '/');
      continue;
    }
    if (line.startsWith('rename to ')) {
      currentFile.isRenamed = true;
      currentFile.newPath = line.slice('rename to '.length).trim().replace(/\\/g, '/');
      currentFile.path = currentFile.newPath;
      continue;
    }
    if (line.startsWith('Binary files ') || line.startsWith('GIT binary patch')) {
      currentFile.isBinary = true;
      continue;
    }
    if (line.startsWith('--- ')) {
      const p = normalizeDiffPath(line.slice(4).split('\t')[0]);
      if (p === null) {
        currentFile.isNew = true;
      } else {
        currentFile.oldPath = p;
      }
      continue;
    }
    if (line.startsWith('+++ ')) {
      const p = normalizeDiffPath(line.slice(4).split('\t')[0]);
      if (p === null) {
        currentFile.isDeleted = true;
        currentFile.newPath = null;
        currentFile.path = currentFile.oldPath || currentFile.path;
      } else {
        currentFile.newPath = p;
        currentFile.path = p;
      }
      continue;
    }

    // Hunk header: @@ -oldStart,oldCount +newStart,newCount @@ context
    if (line.startsWith('@@ ')) {
      const hMatch = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/.exec(line);
      if (hMatch) {
        oldLine = Number(hMatch[1]);
        newLine = Number(hMatch[3]);
        currentHunk = {
          header: line,
          oldStart: oldLine,
          oldCount: hMatch[2] !== undefined ? Number(hMatch[2]) : 1,
          newStart: newLine,
          newCount: hMatch[4] !== undefined ? Number(hMatch[4]) : 1,
          context: (hMatch[5] || '').trim(),
          lines: [],
          added: [],
          removed: []
        };
        currentFile.hunks.push(currentHunk);
      }
      continue;
    }

    if (!currentHunk) continue;

    if (line.startsWith('\\ No newline at end of file')) {
      continue;
    }

    if (line.startsWith('+')) {
      const content = line.slice(1);
      const entry = { type: 'add', lineNumber: newLine, content };
      currentHunk.lines.push(entry);
      currentHunk.added.push(entry);
      currentFile.addedLines.push(entry);
      newLine += 1;
    } else if (line.startsWith('-')) {
      const content = line.slice(1);
      const entry = { type: 'remove', lineNumber: oldLine, content };
      currentHunk.lines.push(entry);
      currentHunk.removed.push(entry);
      currentFile.removedLines.push(entry);
      oldLine += 1;
    } else if (line.startsWith(' ') || line === '') {
      // Only treat empty line as context if still inside hunk bounds
      const expectedMore =
        currentHunk.lines.filter((l) => l.type !== 'add').length < currentHunk.oldCount ||
        currentHunk.lines.filter((l) => l.type !== 'remove').length < currentHunk.newCount;
      if (line.startsWith(' ') || expectedMore) {
        const content = line.startsWith(' ') ? line.slice(1) : '';
        currentHunk.lines.push({
          type: 'context',
          oldLineNumber: oldLine,
          lineNumber: newLine,
          content
        });
        oldLine += 1;
        newLine += 1;
      }
    }
  }

  pushCurrentFile();
  return files;
}
