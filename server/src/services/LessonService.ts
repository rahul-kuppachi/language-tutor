import fs from 'node:fs';
import path from 'node:path';
import { lessonsDir } from '../utils/paths';
import type { Lesson } from '../types';
import { db } from '../db/database';

export class LessonService {
  private lessons: Lesson[] = [];

  load(): void {
    const file = path.join(lessonsDir, 'zh-CN', 'beginner.json');
    this.lessons = JSON.parse(fs.readFileSync(file, 'utf8')) as Lesson[];
    this.lessons.sort((a, b) => a.order - b.order);
  }

  list(): Lesson[] {
    return this.lessons;
  }

  getById(id: string): Lesson {
    const lesson = this.lessons.find((l) => l.id === id);
    if (!lesson) throw new Error(`Lesson not found: ${id}`);
    return lesson;
  }

  currentLesson(childId: string): Lesson {
    const completed = new Set(
      db.prepare('SELECT lesson_id FROM lesson_progress WHERE child_id = ? AND status = ?')
        .all(childId, 'completed')
        .map((row: any) => row.lesson_id)
    );
    return this.lessons.find((lesson) => !completed.has(lesson.id)) ?? this.lessons[this.lessons.length - 1];
  }

  markAttempt(childId: string, lessonId: string, passed: boolean, score: number): void {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO lesson_progress(id, child_id, lesson_id, status, score, attempts, completed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(child_id, lesson_id) DO UPDATE SET
        attempts = attempts + 1,
        score = max(score, excluded.score),
        status = CASE WHEN excluded.status = 'completed' THEN 'completed' ELSE lesson_progress.status END,
        completed_at = CASE WHEN excluded.status = 'completed' THEN excluded.completed_at ELSE lesson_progress.completed_at END
    `).run(`${childId}:${lessonId}`, childId, lessonId, passed ? 'completed' : 'in_progress', score, 1, passed ? now : null);
  }

  progress(childId: string) {
    const rows = db.prepare('SELECT lesson_id, status, score, attempts, completed_at FROM lesson_progress WHERE child_id = ?')
      .all(childId) as any[];
    const completed = rows.filter((r) => r.status === 'completed').length;
    return {
      childId,
      totalLessons: this.lessons.length,
      completedLessons: completed,
      progressPercent: Math.round((completed / this.lessons.length) * 100),
      rows
    };
  }
}
