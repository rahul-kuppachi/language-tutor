export type LessonWord = {
  id: string;
  hanzi: string;
  pinyin: string;
  pinyinNumbered: string;
  english: string;
  syllables: string[];
  tonePattern: number[];
  acceptedTranscripts: string[];
  imagePath: string;
};

export type Lesson = {
  id: string;
  language: string;
  level: number;
  order: number;
  title: string;
  objective: string;
  type: 'word' | 'pinyin' | 'tone' | 'sentence' | 'reading' | 'writing';
  tutorIntro: string;
  word: LessonWord;
  quiz: {
    question: string;
    choices: string[];
    answer: string;
  };
};

export type Scores = {
  wordScore: number;
  syllableScore: number;
  toneScore: number;
  fluencyScore: number;
  totalScore: number;
  passed: boolean;
};

export type PronunciationAttemptResponse = {
  attemptId: string;
  transcript: string;
  scores: Scores;
  toneDebug: unknown;
  issue: string;
  childFriendlyHint: string;
  tutor: TutorResponse;
  reward: {
    points: number;
    stars: number;
    badge?: string;
  };
  nextAction: 'repeat' | 'advance' | 'review';
};

export type TutorResponse = {
  displayText: string;
  speakParts: Array<{ language: 'en-US' | 'zh-CN'; text: string }>;
};
