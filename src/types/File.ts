export type UploadedFile = {
  name: string;             
  size?: string | null;     // optional, human-readable size
  last_modified?: string | null; // optional, ISO timestamp
}
