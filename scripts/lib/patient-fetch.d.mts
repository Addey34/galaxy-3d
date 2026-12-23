export interface PatientResponse<T> {
  ok: boolean;
  status: number;
  body: T;
}
export function fetchPatiently<T = string>(
  url: string,
  init?: RequestInit,
  options?: {
    read?: (response: Response) => Promise<T>;
    fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
    sleep?: (ms: number) => Promise<void>;
  }
): Promise<PatientResponse<T>>;
