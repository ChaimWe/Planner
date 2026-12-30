import { FileExcelOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useState } from 'react';
import { api, withQuery } from '../../services/api';
import { onCallReport, reportMonths } from '../../services/excel';
import { notify } from '../../services/notify';
import type { Member, Team } from '../../types/types';

/** The last twelve months of the on-call people. A day counts when the person was summoned for it. */
export const OnCallReport = ({ teams }: { teams: Team[] }) => {
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try {
      const months = reportMonths();
      const ids = teams.map((t) => t.id);
      const members = (
        await Promise.all(
          [false, true].map((archived) =>
            api.get<Member[]>(withQuery('/members', { teams: ids, archived: archived || undefined })),
          ),
        )
      )
        .flat()
        .filter((m) => m.onCall);
      if (!members.length) {
        notify.info('אין אנשי onCall בצוותים האלה');
        return;
      }
      const days: Record<string, Record<string, Set<string>>> = {};
      for (const m of members) (days[m.team] ??= {})[m.person.id] = new Set(m.activeDates);
      await onCallReport(
        teams
          .map((t) => ({
            name: t.name,
            people: members.filter((m) => m.team === t.id).map((m) => m.person),
            days: days[t.id] ?? {},
          }))
          .filter((t) => t.people.length),
        months,
      );
      notify.success('הדוח ירד למחשב');
    } catch (e) {
      notify.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button icon={<FileExcelOutlined aria-hidden="true" />} loading={busy} onClick={make}>
      דוח onCall
    </Button>
  );
};
