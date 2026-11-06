/**
 * On-disk details the editor should not see but saving must keep: a UTF-8
 * byte-order mark and Windows (CRLF) line endings. The editor works on plain
 * LF text; `encodeText` restores the file's original form on save, so editing
 * a Windows file doesn't rewrite every line ending.
 */

export interface FileFormat {
  bom: boolean;
  crlf: boolean;
}

export const PLAIN_FORMAT: FileFormat = { bom: false, crlf: false };

const BOM = '﻿';

export function decodeText(raw: string): { text: string; format: FileFormat } {
  const bom = raw.startsWith(BOM);
  const body = bom ? raw.slice(1) : raw;
  const crlf = body.includes('\r\n');
  return { text: body.replace(/\r\n?/g, '\n'), format: { bom, crlf } };
}

export function encodeText(text: string, format: FileFormat): string {
  const lines = format.crlf ? text.replace(/\r?\n/g, '\r\n') : text;
  return format.bom ? BOM + lines : lines;
}
