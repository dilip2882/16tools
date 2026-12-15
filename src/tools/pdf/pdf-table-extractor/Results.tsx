'use client';

import { ChevronLeft, ChevronRight, Plus, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { zipFiles } from '@/lib/download';
import type { PDFDocumentProxy } from '@/lib/vendor/pdfjs';
import { Button, DownloadButton, FieldsForm, IconButton, Notice, Pane, Select } from '@/ui';
import {
  baseNameOf,
  cellsOf,
  manualTable,
  tableFileName,
  tableRows,
  toCsv,
  toXlsx,
  type PageResult,
} from './logic';
import { fields, type Options } from './options';
import { PagePreview } from './PagePreview';
import { stateOf, type Found, type TableState } from './run';
import { s } from './strings';
import { TableCard } from './TableCard';

/*
 * What the person sees once tables have been looked for: how to save them,
 * and the pages one at a time, each with its picture and its tables to check
 * and correct. Loaded with the first search, not with the page.
 */

const SAVE_FIELDS = { output: fields.output, wrap: fields.wrap, formulas: fields.formulas };
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function exportRows(cells: string[][], options: Options): string[][] {
  // An .xlsx cell is written as text, so nothing in it can run as a formula.
  return tableRows(cells, {
    wrap: options.wrap,
    formulas: options.output === 'xlsx' ? 'keep' : options.formulas,
  });
}

export interface ResultsProps {
  name: string;
  doc: PDFDocumentProxy;
  found: Found;
  update: (change: (found: Found) => Found) => void;
  values: Options;
  set: <K extends keyof Options>(key: K, value: Options[K]) => void;
}

export default function Results(props: ResultsProps) {
  const [current, setCurrent] = useState(() =>
    Math.max(
      0,
      props.found.pages.findIndex((page) => page.detected.length > 0),
    ),
  );
  const base = baseNameOf(props.name);
  const page = props.found.pages[current] ?? null;
  const pageTables = page ? (props.found.tables[page.number] ?? []) : [];
  const tableCount = props.found.pages.reduce((sum, p) => sum + (props.found.tables[p.number]?.length ?? 0), 0);
  const pageOptions = props.found.pages.map((p, index) => ({
    value: String(index),
    label: s.pageOption(p.number, props.found.tables[p.number]?.length ?? 0),
  }));

  function updateTables(number: number, change: (list: TableState[]) => TableState[]) {
    props.update((previous) => ({
      ...previous,
      tables: { ...previous.tables, [number]: change(previous.tables[number] ?? []) },
    }));
  }

  async function saveAll(): Promise<Blob> {
    const tables = props.found.pages.flatMap((p) =>
      (props.found.tables[p.number] ?? []).map((state, index) => ({
        page: p.number,
        index: index + 1,
        rows: exportRows(cellsOf(p.lines, state.table.grid).cells, props.values),
      })),
    );
    if (props.values.output === 'xlsx') {
      const data = await toXlsx(
        tables.map((t) => ({ name: s.sheetName(t.page, t.index), rows: t.rows })),
      );
      return new Blob([data], { type: XLSX_TYPE });
    }
    const files = tables.map((t) => ({
      name: tableFileName(base, t.page, t.index, 'csv'),
      blob: new Blob([toCsv(t.rows)], { type: 'text/csv;charset=utf-8' }),
    }));
    if (files.length === 1 && files[0]) return files[0].blob;
    return zipFiles(files);
  }

  let saveName = s.zipName(base);
  let saveLabel = s.downloadCsvMany(tableCount);
  if (props.values.output === 'xlsx') {
    saveName = `${base}.xlsx`;
    saveLabel = s.downloadXlsx(tableCount);
  } else if (tableCount === 1) {
    saveName = `${base}.csv`;
    saveLabel = s.downloadCsvOne;
  }

  return (
    <>
      <Pane title={s.exportTitle}>
        <div className="flex flex-col gap-3">
          <FieldsForm
            fields={SAVE_FIELDS}
            values={props.values}
            onChange={(key, value: string) => {
              switch (key) {
                case 'output':
                  if (value === 'csv' || value === 'xlsx') props.set('output', value);
                  break;
                case 'wrap':
                  if (value === 'newline' || value === 'space') props.set('wrap', value);
                  break;
                case 'formulas':
                  if (value === 'protect' || value === 'keep') props.set('formulas', value);
                  break;
              }
            }}
            layout="row"
          />
          {tableCount > 0 ? (
            <DownloadButton
              size="md"
              variant="primary"
              className="self-start"
              filename={saveName}
              content={saveAll}
              label={saveLabel}
            />
          ) : (
            <p className="text-sm text-ink-soft">{s.nothingToSave}</p>
          )}
        </div>
      </Pane>

      {page ? (
        <section aria-labelledby="table-page-heading" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-2">
            <IconButton
              label={s.previousPage}
              icon={<ChevronLeft aria-hidden="true" />}
              disabled={current === 0}
              onClick={() => setCurrent((index) => Math.max(0, index - 1))}
            />
            <Select
              label={s.page}
              value={String(current)}
              options={pageOptions}
              onChange={(value) => setCurrent(Number(value))}
              className="min-w-0 flex-1 sm:max-w-xs"
            />
            <IconButton
              label={s.nextPage}
              icon={<ChevronRight aria-hidden="true" />}
              disabled={current >= props.found.pages.length - 1}
              onClick={() => setCurrent((index) => Math.min(props.found.pages.length - 1, index + 1))}
            />
          </div>
          <h2 id="table-page-heading" className="text-lg font-semibold text-ink">
            {s.pageTitle(page.number)}
          </h2>
          <PageNotes page={page} hasTables={pageTables.length > 0} />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              icon={<Plus aria-hidden="true" />}
              disabled={page.lines.length === 0}
              onClick={() => {
                const table = manualTable(
                  page,
                  pageTables.map((t) => t.table),
                );
                if (table) updateTables(page.number, (list) => [...list, stateOf(table, true)]);
              }}
            >
              {s.addTable}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<Undo2 aria-hidden="true" />}
              onClick={() =>
                updateTables(page.number, () => page.detected.map((table) => stateOf(table)))
              }
            >
              {s.resetPage}
            </Button>
          </div>
          <PagePreview doc={props.doc} page={page} tables={pageTables.map((t) => t.table)} />
          {pageTables.map((state, index) => (
            <TableCard
              key={state.id}
              page={page}
              index={index + 1}
              state={state}
              base={base}
              rowsFor={(cells) => exportRows(cells, { ...props.values, output: 'csv' })}
              onChange={(table) =>
                updateTables(page.number, (list) =>
                  list.map((item) => (item.id === state.id ? { ...item, table } : item)),
                )
              }
              onRemove={() =>
                updateTables(page.number, (list) => list.filter((item) => item.id !== state.id))
              }
            />
          ))}
        </section>
      ) : null}
    </>
  );
}

function PageNotes({ page, hasTables }: { page: PageResult; hasTables: boolean }) {
  const notes: string[] = [];
  if (page.turned > 0) notes.push(s.turnedNote(page.turned));
  if (page.dropped > 0) notes.push(s.droppedNote(page.dropped));
  if (page.truncated) notes.push(s.truncatedNote);
  let status: string | null = null;
  if (!hasTables) {
    if (page.status === 'scanned') status = s.statusScanned;
    else if (page.status === 'blank') status = s.statusBlank;
    else status = s.statusNone;
  }
  return (
    <>
      {status ? <Notice tone={page.status === 'scanned' ? 'warn' : 'info'}>{status}</Notice> : null}
      {notes.map((note) => (
        <Notice key={note} tone="info">
          {note}
        </Notice>
      ))}
    </>
  );
}
