export type Border = {
  color: string;
  kind: 'dashed' | 'dotted' | 'double' | 'solid';
  /** In pixels. */
  width: number;
};

export type CellStyle = {
  borderBottom?: Border;
  borderLeft?: Border;
  borderRight?: Border;
  borderTop?: Border;
  /** Such as #1a2b3c, like all the colors. */
  color?: string;
  fill?: string;
  fontFamily: string;
  /** In points, like in the files. */
  fontSize: number;
  /** Code of the number format, such as 0.00% or General. */
  format: string;
  /** Depends on the value if missing: numbers at the right, texts at the left. */
  horizontal?: 'center' | 'left' | 'right';
  indent?: number;
  isBold?: boolean;
  isItalic?: boolean;
  isStruck?: boolean;
  isUnderlined?: boolean;
  isWrapped?: boolean;
  /** Like in the files: degrees to the left up to 90, to the right from 91 to 180, or 255 for letters one under the other. */
  rotation?: number;
  vertical: 'bottom' | 'middle' | 'top';
};
