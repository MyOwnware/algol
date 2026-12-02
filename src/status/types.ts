import type { Status } from "@/core/status";

export interface Incident {
  title: string;
  url: string;
  updatedAt: number;
}

export interface FeedResult {
  status: Status;
  incident?: Incident;
}
