import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { dataDir } from '../utils/paths';

fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'chinese_tutor.sqlite');
export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS child_profile (
      id TEXT PRIMARY KEY,
      nickname TEXT NOT NULL,
      selected_language TEXT NOT NULL,
      current_level INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lesson_progress (
      id TEXT PRIMARY KEY,
      child_id TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      status TEXT NOT NULL,
      score INTEGER DEFAULT 0,
      attempts INTEGER DEFAULT 0,
      completed_at TEXT,
      UNIQUE(child_id, lesson_id),
      FOREIGN KEY(child_id) REFERENCES child_profile(id)
    );

    CREATE TABLE IF NOT EXISTS pronunciation_attempts (
      id TEXT PRIMARY KEY,
      child_id TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      word_id TEXT NOT NULL,
      expected_hanzi TEXT NOT NULL,
      expected_pinyin TEXT NOT NULL,
      transcript TEXT,
      word_score INTEGER,
      syllable_score INTEGER,
      tone_score INTEGER,
      fluency_score INTEGER,
      total_score INTEGER,
      passed INTEGER,
      feedback TEXT,
      attempted_at TEXT NOT NULL,
      FOREIGN KEY(child_id) REFERENCES child_profile(id)
    );

    CREATE TABLE IF NOT EXISTS skill_mastery (
      id TEXT PRIMARY KEY,
      child_id TEXT NOT NULL,
      skill_type TEXT NOT NULL,
      skill_key TEXT NOT NULL,
      mastery_score INTEGER DEFAULT 0,
      attempts INTEGER DEFAULT 0,
      last_practiced_at TEXT,
      UNIQUE(child_id, skill_type, skill_key),
      FOREIGN KEY(child_id) REFERENCES child_profile(id)
    );

    CREATE TABLE IF NOT EXISTS rewards (
      id TEXT PRIMARY KEY,
      child_id TEXT NOT NULL,
      reward_type TEXT NOT NULL,
      reward_name TEXT NOT NULL,
      points INTEGER DEFAULT 0,
      earned_at TEXT NOT NULL,
      FOREIGN KEY(child_id) REFERENCES child_profile(id)
    );
  `);

  const existing = db.prepare('SELECT id FROM child_profile WHERE id = ?').get('local-child');
  if (!existing) {
    db.prepare(`
      INSERT INTO child_profile(id, nickname, selected_language, current_level, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run('local-child', 'Learner', 'zh-CN', 0, new Date().toISOString());
  }
}
