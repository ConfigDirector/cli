const COLUMN_GAP = "   ";

export type ColumnAlignment = "left" | "right";

const widestCellOf = (rows: ReadonlyArray<readonly string[]>, column: number): number =>
  Math.max(0, ...rows.map((row) => row[column]?.length ?? 0));

const paddedCell = (
  cell: string,
  width: number,
  alignment: ColumnAlignment,
  isLastInRow: boolean,
): string => {
  switch (alignment) {
    case "left":
      return isLastInRow ? cell : cell.padEnd(width);
    case "right":
      return cell.padStart(width);
  }
};

export const alignedColumns = (
  rows: ReadonlyArray<readonly string[]>,
  alignments: readonly ColumnAlignment[] = [],
): string[] =>
  rows.map((row) =>
    row
      .map((cell, column) =>
        paddedCell(cell, widestCellOf(rows, column), alignments[column] ?? "left", column === row.length - 1),
      )
      .join(COLUMN_GAP),
  );

export type ListingOptions = { headers: boolean };

export const alignedListing = (
  headerRow: readonly string[],
  rows: ReadonlyArray<readonly string[]>,
  options: ListingOptions,
  alignments: readonly ColumnAlignment[] = [],
): string[] => alignedColumns(options.headers ? [headerRow, ...rows] : rows, alignments);
