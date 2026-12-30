import type { Borders, Cell, Workbook, Worksheet } from 'exceljs';
import type { Duty, Member, PersonLite, Shift, Team } from '../types/types';
import { inkOn, solid } from '../utils/color';
import { WEEKDAYS, addDays, dayjs, daysBetween, fmtShort, iso, weekdayOf } from '../utils/dates';
import { isAvailable } from '../utils/roster';

/** The library is large, so it is only fetched when a file is asked for. */
const book = async (): Promise<Workbook> => {
  const m = await import('exceljs');
  return new (m.default ?? m).Workbook();
};
const argb = (hex: string) => `FF${solid(hex).slice(1).toUpperCase()}`;
const fill = (c: Cell, hex: string) => {
  c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(hex) } };
  c.font = { ...c.font, color: { argb: argb(inkOn(hex)) } };
};
const grid = (hex: string, style: 'thin' | 'medium' = 'thin'): Partial<Borders> => {
  const s = { style, color: { argb: argb(hex) } };
  return { top: s, bottom: s, left: s, right: s };
};
const middle = { horizontal: 'center', vertical: 'middle', wrapText: true } as const;
const save = async (wb: Workbook, name: string) => {
  const url = URL.createObjectURL(
    new Blob([await wb.xlsx.writeBuffer()], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[\\/:*?"<>|]/g, '-')}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};
/** Excel refuses some signs in a sheet name, more than 31 letters, and two sheets with one name. */
const sheetName = (wb: Workbook, name: string) => {
  const base =
    name
      .replace(/[\\/?*[\]:']/g, ' ')
      .trim()
      .slice(0, 28) || 'גיליון';
  let out = base;
  for (let i = 2; wb.worksheets.some((w) => w.name.toLowerCase() === out.toLowerCase()); i += 1) out = `${base} ${i}`;
  return out;
};
const dayTitle = (d: string) => `${WEEKDAYS[weekdayOf(d)]} ${fmtShort(d)}`;

/** The team's table: people down, days across, grouped as on the page. */
export const teamTable = async (
  team: Team,
  days: string[],
  groups: Member[][],
  cell: (person: string, date: string) => Shift[],
) => {
  const wb = await book();
  const ws = wb.addWorksheet(sheetName(wb, team.name), {
    views: [{ rightToLeft: true, state: 'frozen', xSplit: 1, ySplit: 1 }],
  });
  ws.getColumn(1).width = 22;
  days.forEach((_, i) => {
    ws.getColumn(i + 2).width = 13;
  });
  const head = ws.addRow(['שם', ...days.map(dayTitle)]);
  head.height = 24;
  head.eachCell((c) => {
    fill(c, '#F7F9FB');
    c.font = { bold: true, color: { argb: 'FF334155' } };
    c.border = grid('#D8DEE4');
    c.alignment = middle;
  });
  groups
    .filter((g) => g.length)
    .forEach((g, at) => {
      if (at) {
        const sep = ws.addRow([]);
        sep.height = 6;
        for (let i = 1; i <= days.length + 1; i += 1) fill(sep.getCell(i), '#F6F8FA');
      }
      for (const m of g) {
        const row = ws.addRow([
          m.person.name,
          ...days.map((d) =>
            cell(m.person.id, d)
              .map((s) => s.title)
              .join('+'),
          ),
        ]);
        row.height = 22;
        const base = m.role === 'teamLead' ? '#E6F7F2' : m.onCall ? '#E9ECEF' : '#FFFFFF';
        row.eachCell({ includeEmpty: true }, (c, i) => {
          c.border = grid('#D8DEE4');
          c.alignment = middle;
          const own = i > 1 ? cell(m.person.id, days[i - 2]) : [];
          fill(c, own.length ? own[0].color : i > 1 && !isAvailable(m, days[i - 2]) ? '#F3F4F6' : base);
        });
      }
    });
  await save(wb, `איוש - ${team.name}`);
};

export interface GridTable {
  name: string;
  groups: { name: string; rows: { shift: Shift; team: string; names: (date: string) => string }[] }[];
}
/** The inter-team tables: a sheet for each. */
export const interTeamTables = async (file: string, days: string[], tables: GridTable[]) => {
  const wb = await book();
  for (const t of tables) {
    const ws: Worksheet = wb.addWorksheet(sheetName(wb, t.name), { views: [{ rightToLeft: true }] });
    const width = days.length + 2;
    for (let i = 1; i <= width; i += 1) ws.getColumn(i).width = 16;
    const title = ws.addRow([t.name]);
    ws.mergeCells(1, 1, 1, width);
    title.height = 40;
    const head = ws.addRow(['קיבוץ משמרת', 'שם משמרת', ...days.map(dayTitle)]);
    head.height = 40;
    for (const r of [title, head])
      r.eachCell({ includeEmpty: true }, (c) => {
        fill(c, '#DBDBDB');
        c.font = { bold: true };
        c.alignment = middle;
        c.border = grid('#808080');
      });
    for (const g of t.groups) {
      const first = ws.rowCount + 1;
      for (const r of g.rows) {
        const row = ws.addRow([g.name, `${r.shift.title} / ${r.team}`, ...days.map(r.names)]);
        row.height = 40;
        row.eachCell({ includeEmpty: true }, (c, i) => {
          c.alignment = middle;
          c.border = grid('#808080');
          if (i === 2) fill(c, r.shift.color);
          if (i === 1) {
            fill(c, '#DBDBDB');
            c.font = { bold: true };
          }
        });
      }
      if (g.rows.length > 1) ws.mergeCells(first, 1, ws.rowCount, 1);
    }
  }
  await save(wb, file);
};

const TYPE_COLORS: Record<string, string> = {
  web: '#ffe699',
  'סוג 1': '#bfbfbf',
  'סוג 2': '#ccccff',
  'סוג 3': '#99ccff',
  'סוג 4': '#ccff99',
  'סוג 5': '#ff9999',
  'סוג 6': '#f8cbad',
  'סוג 7': '#ddebf7',
};
/** The duty table of one week. */
export const dutyTable = async (duty: Duty, days: string[]) => {
  const wb = await book();
  const ws = wb.addWorksheet('טבלת תורנים', { views: [{ rightToLeft: true, state: 'frozen', xSplit: 4, ySplit: 1 }] });
  [18, 18, 20, 10, ...days.map(() => 18)].forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });
  const names = (ids: string[]) =>
    ids
      .map((id) => duty.people.find((p) => p.id === id)?.name ?? '')
      .filter(Boolean)
      .join(', ');
  const draw = (values: string[], color: (i: number) => string | null) => {
    const row = ws.addRow(values);
    row.height = 30;
    row.eachCell({ includeEmpty: true }, (c, i) => {
      c.border = grid('#808080');
      c.alignment = middle;
      const x = color(i);
      if (x) fill(c, x);
    });
    return row;
  };
  draw(['משמרת', 'מחלקה', 'צוות', 'סוג', ...days.map(dayTitle)], () => '#DBDBDB').eachCell((c) => {
    c.font = { bold: true };
  });
  for (const s of duty.shifts) {
    draw(
      [
        s.title,
        '',
        '',
        '',
        ...days.map((d) => {
          const x = duty.duties.find((y) => y.shift === s.id && y.date === d);
          return x ? names(x.people) || duty.departments.find((y) => y.id === x.department)?.name || '' : '';
        }),
      ],
      (i) => (i === 1 ? s.color : i > 4 ? '#ffecab' : null),
    );
  }
  for (const dep of [
    ...duty.departments,
    ...(duty.others.length ? [{ id: 'others', name: '', color: '#D9D9D9', teams: duty.others }] : []),
  ]) {
    const first = ws.rowCount + 1;
    for (const t of dep.teams)
      draw(
        [
          'תורנות לילה',
          dep.name,
          t.name,
          t.type,
          ...days.map((d) => names(t.night.find((n) => n.date === d)?.people ?? [])),
        ],
        (i) => (i === 2 ? dep.color : i === 4 ? (TYPE_COLORS[t.type] ?? null) : null),
      );
    if (dep.teams.length > 1) ws.mergeCells(first, 2, ws.rowCount, 2);
  }
  await save(wb, `תורנים ${dayjs(days[0]).format('DD-MM-YYYY')} - ${dayjs(days.at(-1)).format('DD-MM-YYYY')}`);
};

export interface OnCallTeam {
  name: string;
  people: PersonLite[];
  days: Record<string, Set<string>>;
}
/** On-call attendance: a sheet for each month, a 1 for each day summoned, and totals. */
export const onCallReport = async (teams: OnCallTeam[], months: string[]) => {
  const wb = await book();
  for (const month of months) {
    const from = `${month}-01`;
    const days = daysBetween(from, addDays(iso(dayjs(from).add(1, 'month')), -1));
    const ws = wb.addWorksheet(sheetName(wb, dayjs(from).format('MM-YYYY')), {
      views: [{ rightToLeft: true, state: 'frozen', xSplit: 2, ySplit: 1 }],
    });
    ws.getColumn(1).width = 20;
    ws.getColumn(2).width = 22;
    days.forEach((_, i) => {
      ws.getColumn(i + 3).width = 5;
    });
    ws.getColumn(days.length + 3).width = 12;
    const head = ws.addRow(['צוות', 'שם', ...days.map((d) => Number(d.slice(8))), 'סה"כ']);
    head.eachCell((c) => {
      fill(c, '#DBDBDB');
      c.font = { bold: true };
      c.alignment = middle;
      c.border = grid('#808080');
    });
    let all = 0;
    const allDays = days.map(() => 0);
    for (const t of teams) {
      let sum = 0;
      const byDay = days.map(() => 0);
      for (const p of t.people) {
        const on = days.map((d) => (t.days[p.id]?.has(d) ? 1 : 0));
        const n = on.reduce<number>((a, b) => a + b, 0);
        sum += n;
        on.forEach((x, i) => {
          byDay[i] += x;
          allDays[i] += x;
        });
        ws.addRow([t.name, p.name, ...on.map((x) => x || ''), n]).eachCell({ includeEmpty: true }, (c) => {
          c.border = grid('#D8DEE4');
          c.alignment = middle;
        });
      }
      all += sum;
      ws.addRow([`סה"כ ${t.name}`, '', ...byDay, sum]).eachCell({ includeEmpty: true }, (c) => {
        fill(c, '#E6F7F2');
        c.font = { bold: true };
        c.border = grid('#808080');
      });
    }
    ws.addRow(['סכום כללי', '', ...allDays, all]).eachCell({ includeEmpty: true }, (c) => {
      fill(c, '#DBDBDB');
      c.font = { bold: true };
      c.border = grid('#808080');
    });
  }
  await save(wb, 'onCall_report');
};
export const reportMonths = () => Array.from({ length: 12 }, (_, i) => dayjs().subtract(i, 'month').format('YYYY-MM'));
