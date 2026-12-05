export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export interface Event {
  id: string;
  title: string;
  start: string; // ISO 8601
  end?: string; // ISO 8601
  allDay?: boolean;
  location?: string;
  notes?: string;
  notePaths?: string[];
  source?: string;
  done?: boolean;
}

export interface Task {
  id: string;
  title: string;
  done: boolean;
  due?: string; // ISO date or datetime
  priority?: Priority;
  notePaths?: string[];
  source?: string;
}

export interface Note {
  id: string;
  path: string; // relative path to .md file
  title: string;
  body: string;
  tags?: string[];
  links?: string[]; // paths to other notes
  done?: boolean;
}

export interface Action {
  id: string;
  kind: 'event' | 'task' | 'note';
  title: string;
  due?: string;
  priority?: Priority;
  notePaths?: string[];
  sourceId: string;
  done: boolean;
}

export interface Proof {
  id: string;
  actionId: string;
  text: string;
  kind: 'file' | 'link' | 'sentence';
  createdAt: string; // ISO 8601
}
