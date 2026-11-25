import { parse } from 'csv-parse/sync';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(__dirname, '../../test-data');

/**
 * Reads a CSV file from /test-data into typed rows.
 * Header names become object keys; rows whose first column starts with "#" are ignored.
 */
export function readCsv<T extends Record<string, string>>(fileName: string): T[] {
  const content = fs.readFileSync(path.join(DATA_DIR, fileName), 'utf-8');
  return parse(content, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    comment: '#',
  }) as T[];
}
