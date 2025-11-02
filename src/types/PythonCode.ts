export interface PythonCode {
  id: string;
  code: string;
  description: string | null;
  type: "tool" | "workflow";
  created_at: string | null;
  updated_at: string | null;
}

export interface PaginatedPythonCodeResponse {
  items: PythonCode[];
  total: number;
  page: number;
  page_size: number;
}

