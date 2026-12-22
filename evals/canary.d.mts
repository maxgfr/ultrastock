export type Verdict = "ok" | "drift" | "refused" | "unreachable" | "barred";
export interface Judged {
  verdict: Verdict;
  detail: string;
}
export interface CanaryState {
  missed: Record<string, number>;
  findings: string[];
  red: boolean;
}
export const PATIENCE: { refused: number; unreachable: number };
export function verdictOf(text: string): Verdict | undefined;
export function failuresIn(json: unknown): string[];
export function judge(attempt: { status: number; stderr?: string; json?: unknown; missing?: string[] }): Judged;
export function fold(previous: unknown, results: Array<{ id: string; verdict: string; detail: string }>): CanaryState;
