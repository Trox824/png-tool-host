'use client';

import { TableSkeleton } from '~/components/shared/table-skeleton';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/components/ui/table';
import {
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ExpandedState,
  type PaginationState,
  type SortingState,
} from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUpDown,
} from 'lucide-react';
import { Fragment, useState, type ReactNode } from 'react';

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    align?: 'left' | 'right';
  }
}

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  emptyMessage?: string;
  isLoading?: boolean;
  searchPlaceholder?: string;
  pageSize?: number;
  // Extra filter controls rendered inline next to the search input.
  filters?: ReactNode;
  // Action controls (e.g. an "Add" button) pinned to the right of the toolbar.
  actions?: ReactNode;

  // Server-side mode: pass these to switch off client pagination/search and
  // drive paging/search from the parent (e.g. a paginated API).
  manualPagination?: boolean;
  pageCount?: number;
  pageIndex?: number;
  onPaginationChange?: (next: PaginationState) => void;
  searchValue?: string;
  onSearchChange?: (value: string) => void;

  // Row expansion: when both are provided, an expander column is shown and
  // renderSubRow is rendered beneath each expanded row.
  getRowCanExpand?: (row: TData) => boolean;
  renderSubRow?: (row: TData) => ReactNode;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

export function DataTable<TData, TValue>({
  columns,
  data,
  emptyMessage = 'No data',
  isLoading = false,
  searchPlaceholder,
  pageSize = 10,
  manualPagination = false,
  pageCount,
  pageIndex = 0,
  onPaginationChange,
  searchValue,
  onSearchChange,
  filters,
  actions,
  getRowCanExpand,
  renderSubRow,
}: DataTableProps<TData, TValue>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState('');
  const [expanded, setExpanded] = useState<ExpandedState>({});
  const expandable = !!getRowCanExpand && !!renderSubRow;

  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      ...(expandable ? { expanded } : {}),
      ...(manualPagination
        ? { pagination: { pageIndex, pageSize } }
        : { globalFilter }),
    },
    onSortingChange: setSorting,
    onExpandedChange: expandable ? setExpanded : undefined,
    getRowCanExpand: expandable
      ? (row) => getRowCanExpand(row.original)
      : undefined,
    getExpandedRowModel: expandable ? getExpandedRowModel() : undefined,
    onGlobalFilterChange: manualPagination ? undefined : setGlobalFilter,
    // In client mode we omit onPaginationChange so the table keeps its built-in
    // state updater — passing `undefined` here would clobber that default and
    // turn nextPage()/previousPage() into no-ops.
    ...(manualPagination
      ? {
          onPaginationChange: (updater) => {
            const next =
              typeof updater === 'function'
                ? updater({ pageIndex, pageSize })
                : updater;
            onPaginationChange?.(next);
          },
        }
      : {}),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    manualPagination,
    pageCount: manualPagination ? pageCount : undefined,
    ...(manualPagination
      ? {}
      : {
          getFilteredRowModel: getFilteredRowModel(),
          getPaginationRowModel: getPaginationRowModel(),
          initialState: { pagination: { pageSize } },
        }),
  });

  const showSearch = manualPagination ? !!onSearchChange : !!searchPlaceholder;
  const totalPages = manualPagination ? (pageCount ?? 1) : table.getPageCount();
  const currentPage = manualPagination
    ? pageIndex + 1
    : table.getState().pagination.pageIndex + 1;
  const showPagination = manualPagination || totalPages > 1;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {(showSearch || !!filters || !!actions) && (
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {showSearch && (
            <Input
              value={manualPagination ? (searchValue ?? '') : globalFilter}
              onChange={(e) =>
                manualPagination
                  ? onSearchChange?.(e.target.value)
                  : setGlobalFilter(e.target.value)
              }
              placeholder={searchPlaceholder}
              className="h-9 w-64"
            />
          )}
          {filters}
          {actions && (
            <div className="ml-auto flex items-center gap-2">{actions}</div>
          )}
        </div>
      )}

      {isLoading ? (
        <TableSkeleton columns={columns.length} />
      ) : (
        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-hairline [&_[data-slot=table-container]]:overflow-visible">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-surface-1">
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {expandable && <TableHead className="w-8" />}
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    const alignRight =
                      header.column.columnDef.meta?.align === 'right';
                    return (
                      <TableHead
                        key={header.id}
                        className={alignRight ? 'text-right' : undefined}
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className={`flex items-center gap-1 hover:text-ink ${alignRight ? 'w-full justify-end' : ''}`}
                          >
                            {flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )}
                            {sorted === 'asc' ? (
                              <ArrowUp className="h-3.5 w-3.5" />
                            ) : sorted === 'desc' ? (
                              <ArrowDown className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronsUpDown className="h-3.5 w-3.5 opacity-50" />
                            )}
                          </button>
                        ) : (
                          flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )
                        )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows?.length ? (
                table.getRowModel().rows.map((row) => (
                  <Fragment key={row.id}>
                    <TableRow
                      className={
                        expandable && row.getCanExpand()
                          ? 'cursor-pointer'
                          : undefined
                      }
                      onClick={
                        expandable && row.getCanExpand()
                          ? row.getToggleExpandedHandler()
                          : undefined
                      }
                    >
                      {expandable && (
                        <TableCell className="w-8">
                          {row.getCanExpand() && (
                            <button
                              type="button"
                              onClick={row.getToggleExpandedHandler()}
                              className="flex items-center text-ink-subtle hover:text-ink"
                              aria-label={
                                row.getIsExpanded() ? 'Collapse' : 'Expand'
                              }
                            >
                              {row.getIsExpanded() ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </button>
                          )}
                        </TableCell>
                      )}
                      {row.getVisibleCells().map((cell) => {
                        const alignRight =
                          cell.column.columnDef.meta?.align === 'right';
                        return (
                          <TableCell
                            key={cell.id}
                            className={alignRight ? 'text-right' : undefined}
                          >
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext(),
                            )}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                    {expandable && row.getIsExpanded() && (
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableCell colSpan={row.getVisibleCells().length + 1}>
                          {renderSubRow?.(row.original)}
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                ))
              ) : (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + (expandable ? 1 : 0)}
                    className="h-24 text-center text-ink-subtle"
                  >
                    {emptyMessage}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}

      {showPagination && (
        <div className="flex shrink-0 items-center justify-between gap-4">
          <span className="text-xs text-ink-subtle">
            Page {currentPage} / {totalPages}
          </span>
          <div className="flex items-center gap-2">
            {manualPagination && (
              <Select
                value={pageSize.toString()}
                onValueChange={(value) =>
                  onPaginationChange?.({
                    pageIndex: 0,
                    pageSize: Number(value),
                  })
                }
              >
                <SelectTrigger className="h-8 w-[72px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAGE_SIZE_OPTIONS.map((size) => (
                    <SelectItem key={size} value={size.toString()}>
                      {size}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {manualPagination && (
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() => onPaginationChange?.({ pageIndex: 0, pageSize })}
                disabled={currentPage <= 1}
              >
                <ChevronsLeft className="h-4 w-4" />
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              Next
            </Button>
            {manualPagination && (
              <Button
                variant="outline"
                size="icon"
                className="h-8 w-8"
                onClick={() =>
                  onPaginationChange?.({ pageIndex: totalPages - 1, pageSize })
                }
                disabled={currentPage >= totalPages}
              >
                <ChevronsRight className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
