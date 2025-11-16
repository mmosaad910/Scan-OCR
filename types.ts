
export enum ProcessingStatus {
  IDLE = 'IDLE',
  DETECTING_CORNERS = 'DETECTING_CORNERS',
  PROCESSING_IMAGE = 'PROCESSING_IMAGE',
  EXTRACTING_TEXT = 'EXTRACTING_TEXT',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR'
}

export interface ScanSettings {
  threshold: number; // 0-255
  contrast: number; // 0-200
  brightness: number; // -100 to 100
  grayscale: boolean;
}

export interface ExtractedContent {
  text: string;
  language: string | null;
}

export interface Point {
  x: number;
  y: number;
}
