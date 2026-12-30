import { BarChartOutlined, CalendarOutlined, LeftOutlined, RightOutlined, TableOutlined } from '@ant-design/icons';
import { Button, DatePicker, Empty, Tooltip as Hint } from 'antd';
import { useState, type CSSProperties, type ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DATE_FORMAT, dayjs, iso } from '../../utils/dates';
import css from './AdminStatistics.module.css';

export interface Series {
  key: string;
  name: string;
  color: string;
}
export type Row = { label: string } & Record<string, string | number>;
export const dot = (color: string) => ({ '--c': color }) as CSSProperties;
/** The coloured line on top of every box. The original picks one at random on every visit; here each box keeps its own. */
const TOPS = [
  '#b991e0',
  '#f58858',
  '#feb5cd',
  '#79c3e3',
  '#c09770',
  '#9ca7c4',
  '#73a8b4',
  '#ffe3a8',
  '#9aa1bb',
  '#f06d4d',
];
export const top = (n: number) => ({ '--top': TOPS[n] }) as CSSProperties;

/** A small box with a date between two arrows. */
export const Stepper = ({
  value,
  set,
  picker,
  label,
  unit,
  step,
  className = '',
}: {
  value: string;
  set: (d: string) => void;
  picker?: 'month' | 'week';
  label: string;
  unit: [string, string];
  step: (n: number) => void;
  className?: string;
}) => (
  <div className={`${css.stepper} ${className}`} role="group" aria-label={label}>
    <Button type="text" icon={<RightOutlined aria-hidden="true" />} aria-label={unit[0]} onClick={() => step(-1)} />
    <DatePicker
      variant="borderless"
      allowClear={false}
      inputReadOnly
      aria-label={label}
      picker={picker}
      suffixIcon={<CalendarOutlined aria-hidden="true" />}
      format={picker === 'month' ? 'MM/YYYY' : DATE_FORMAT}
      value={dayjs(value)}
      onChange={(d) => d && set(iso(d))}
    />
    <Button type="text" icon={<LeftOutlined aria-hidden="true" />} aria-label={unit[1]} onClick={() => step(1)} />
  </div>
);

const Tip = ({
  active,
  payload,
  label,
  series,
}: {
  active?: boolean;
  payload?: { dataKey?: string | number; payload?: Row }[];
  label?: string;
  series: Series[];
}) => {
  const row = payload?.[0]?.payload;
  return active && row ? (
    <div className={css.tip}>
      {label}
      {series
        .filter((s) => series.length < 3 || row[s.key])
        .map((s) => (
          <div key={s.key}>
            {s.name}: {row[s.key] ?? 0}
          </div>
        ))}
    </div>
  ) : null;
};
interface BoxProps {
  title: string;
  n: number;
  width: string;
  size: string;
  children?: ReactNode;
  controls?: ReactNode;
}
export const Box = ({ title, n, width, size, controls, children }: BoxProps) => (
  <section className={`${css.box} ${size}`} style={{ ...top(n), width }} aria-label={title}>
    <div className={css.boxHead}>
      <h3>{title}</h3>
      <div>{controls}</div>
    </div>
    {children}
  </section>
);

/** A chart in a white box, and the same numbers as a table one press away. */
export const Graph = ({
  rows,
  series,
  kind,
  first = 'תאריך',
  mark,
  empty = 'אין נתונים להצגה בתקופה הזו.',
  legend = false,
  controls,
  under,
  colors,
  ...box
}: Omit<BoxProps, 'children'> & {
  rows: Row[];
  series: Series[];
  kind: 'line' | 'bar';
  first?: string;
  mark?: string;
  empty?: string;
  legend?: boolean;
  under?: ReactNode;
  /** A colour for each bar, where there is one series. */ colors?: string[];
}) => {
  const [table, setTable] = useState(false);
  const none = !rows.some((r) => series.some((s) => Number(r[s.key]) > 0));
  const flip = (
    <Hint title={table ? 'הצגה כגרף' : 'הצגה כטבלה'}>
      <Button
        type="text"
        size="small"
        icon={table ? <BarChartOutlined aria-hidden="true" /> : <TableOutlined aria-hidden="true" />}
        aria-label={`${table ? 'הצגה כגרף' : 'הצגה כטבלה'}: ${box.title}`}
        onClick={() => setTable(!table)}
      />
    </Hint>
  );
  const today = ({ x, y, payload }: { x: number; y: number; payload: { value: string } }) => (
    <text
      x={x}
      y={y + 14}
      textAnchor="middle"
      className="recharts-cartesian-axis-tick-value"
      fontSize={payload.value === mark ? 17 : 13}
      fontWeight={payload.value === mark ? 700 : 500}
    >
      {payload.value}
    </text>
  );
  const parts = [
    <CartesianGrid key="g" strokeDasharray="3 3" stroke="var(--line-strong)" vertical={kind === 'bar'} />,
    <XAxis
      key="x"
      dataKey="label"
      interval={kind === 'line' ? 0 : 'preserveStartEnd'}
      stroke="var(--axis)"
      tick={today}
    />,
    <YAxis key="y" allowDecimals={false} width={34} stroke="var(--axis)" tick={{ fontSize: 13 }} />,
    <Tooltip key="t" cursor={{ fill: 'var(--back)' }} content={<Tip series={series} />} />,
    mark && kind === 'line' ? <ReferenceLine key="m" x={mark} stroke="var(--text)" /> : null,
  ];
  const margin = { top: 10, right: 22, left: 0, bottom: 0 };
  return (
    <Box
      {...box}
      controls={
        <>
          {legend && (
            <ul className={`plain-list ${css.legend}`}>
              {series.map((s) => (
                <li key={s.key} style={dot(s.color)}>
                  {s.name}
                </li>
              ))}
            </ul>
          )}
          {controls}
          {!none && flip}
        </>
      }
    >
      {under}
      {none ? (
        <div className={css.none}>
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={empty} />
        </div>
      ) : table ? (
        <div className={css.numbers} tabIndex={0} role="region" aria-label={box.title}>
          <table>
            <thead>
              <tr>
                <th scope="col">{first}</th>
                {series.map((s) => (
                  <th key={s.key} scope="col">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  {series.map((s) => (
                    <td key={s.key}>{r[s.key] ?? 0}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={css.plot} role="img" aria-label={`${box.title}. המספרים המלאים זמינים בהצגה כטבלה.`}>
          <ResponsiveContainer>
            {kind === 'line' ? (
              <ComposedChart data={rows} margin={margin}>
                {parts}
                {series.map((s) => (
                  <Line
                    key={s.key}
                    type="monotone"
                    dataKey={s.key}
                    stroke={s.color}
                    dot={{ r: 3, fill: 'var(--surface)' }}
                    activeDot={{ r: 7 }}
                    isAnimationActive={false}
                  />
                ))}
              </ComposedChart>
            ) : (
              <BarChart data={rows} margin={margin} maxBarSize={40}>
                {parts}
                {series.map((s) => (
                  <Bar key={s.key} dataKey={s.key} fill={s.color} stackId="a" isAnimationActive={false}>
                    {colors?.map((c) => (
                      <Cell key={c} fill={c} />
                    ))}
                  </Bar>
                ))}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </Box>
  );
};
/** Parts of a whole, with their numbers beside the ring. */
export const Ring = ({
  parts,
  empty,
  ...box
}: Omit<BoxProps, 'children'> & { parts: { name: string; value: number; color: string }[]; empty: string }) => (
  <Box {...box}>
    <div className={css.pie}>
      <ul className={`plain-list ${css.parts}`}>
        {parts.map((p) => (
          <li key={p.name} style={dot(p.color)}>
            <span>
              <span className="num">{p.value}</span> - {p.name}
            </span>
          </li>
        ))}
      </ul>
      {parts.some((p) => p.value) ? (
        <div aria-hidden="true">
          <ResponsiveContainer>
            <PieChart>
              <Pie
                data={parts}
                dataKey="value"
                innerRadius="50%"
                outerRadius="92%"
                stroke="var(--surface)"
                isAnimationActive={false}
              >
                {parts.map((p) => (
                  <Cell key={p.name} fill={p.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className={css.none}>
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={empty} />
        </div>
      )}
    </div>
  </Box>
);
