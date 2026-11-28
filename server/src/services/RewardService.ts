import { v4 as uuidv4 } from 'uuid';
import { db } from '../db/database';

export class RewardService {
  award(childId: string, lessonId: string, totalScore: number, passed: boolean) {
    const points = passed ? (totalScore >= 90 ? 15 : 10) : 2;
    const stars = passed ? (totalScore >= 90 ? 3 : totalScore >= 80 ? 2 : 1) : 0;
    let badge: string | undefined;

    if (passed) {
      const previous = db.prepare('SELECT COUNT(*) as c FROM rewards WHERE child_id = ? AND reward_name = ?')
        .get(childId, `Completed ${lessonId}`) as any;
      if (previous.c === 0) badge = `Completed ${lessonId}`;
    }

    db.prepare(`
      INSERT INTO rewards(id, child_id, reward_type, reward_name, points, earned_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), childId, passed ? 'lesson' : 'practice', badge ?? 'Practice Try', points, new Date().toISOString());

    return { points, stars, badge };
  }

  summary(childId: string) {
    const row = db.prepare('SELECT COALESCE(SUM(points),0) as points, COUNT(*) as rewards FROM rewards WHERE child_id = ?')
      .get(childId) as any;
    return row;
  }
}
