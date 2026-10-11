import type { TriageInput, TriageResult } from "@medicare360/shared";

export interface ITriageProvider {
  name: string;
  assess(input: TriageInput): Promise<TriageResult>;
}
