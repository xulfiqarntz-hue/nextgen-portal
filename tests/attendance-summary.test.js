const test = require('node:test');
const assert = require('node:assert/strict');

const attendanceRouter = require('../routes/attendance');
const { computeTeacherAttendanceSummary } = attendanceRouter._helpers;

test('counts marked present logs on both scheduled and non-scheduled days while keeping timetable total/absent', () => {
  const classes = [{
    teacher: 'teach1',
    students: ['stu1'],
    days: ['Monday', 'Tuesday', 'Wednesday']
  }];
  // Dec 1 - Dec 26, 2026: Mon/Tue/Wed = Dec 1, 2, 7, 8, 9, 14, 15, 16, 21, 22, 23 (11 scheduled)
  // Plus extra classes marked on Thu (17), Fri (18), Sat (19) -> 8 scheduled + 3 unscheduled = 11 marked present
  const logs = [
    { date: '2026-12-23', status: 'present' },
    { date: '2026-12-22', status: 'present' },
    { date: '2026-12-21', status: 'present' },
    { date: '2026-12-19', status: 'present' }, // Saturday (not scheduled)
    { date: '2026-12-18', status: 'present' }, // Friday (not scheduled)
    { date: '2026-12-17', status: 'present' }, // Thursday (not scheduled)
    { date: '2026-12-08', status: 'present' },
    { date: '2026-12-07', status: 'present' }
  ];

  const summary = computeTeacherAttendanceSummary({
    logs,
    classes,
    teacherId: 'teach1',
    studentId: 'stu1',
    minDate: '2026-12-01',
    maxDate: '2026-12-26'
  });

  assert.equal(summary.present, 8);
  assert.equal(summary.total, 11);
  assert.equal(summary.absent, 3);
  assert.equal(summary.late, 0);
});

test('caps total at logs.length when extra classes exceed timetable schedule', () => {
  const classes = [{
    teacher: 'teach1',
    students: ['stu1'],
    days: ['Monday']
  }];
  // Dec 1 - Dec 14, 2026 has 2 Mondays (Dec 7, Dec 14), but 4 present classes were marked
  const logs = [
    { date: '2026-12-07', status: 'present' },
    { date: '2026-12-08', status: 'present' },
    { date: '2026-12-10', status: 'present' },
    { date: '2026-12-14', status: 'present' }
  ];

  const summary = computeTeacherAttendanceSummary({
    logs,
    classes,
    teacherId: 'teach1',
    studentId: 'stu1',
    minDate: '2026-12-01',
    maxDate: '2026-12-14'
  });

  assert.equal(summary.present, 4);
  assert.equal(summary.total, 4);
  assert.equal(summary.absent, 0);
  assert.equal(summary.presentPct, 100);
});

test('counts late and explicit absent statuses accurately alongside scheduled absences', () => {
  const classes = [{
    teacher: 'teach1',
    students: ['stu1'],
    days: ['Monday', 'Wednesday']
  }];
  // Dec 1 - Dec 14, 2026: Mon Dec 7, Wed Dec 2, Wed Dec 9, Mon Dec 14 = 4 scheduled
  const logs = [
    { date: '2026-12-02', status: 'present' },
    { date: '2026-12-07', status: 'late' },
    { date: '2026-12-09', status: 'absent' }
  ];

  const summary = computeTeacherAttendanceSummary({
    logs,
    classes,
    teacherId: 'teach1',
    studentId: 'stu1',
    minDate: '2026-12-01',
    maxDate: '2026-12-14'
  });

  assert.equal(summary.present, 1);
  assert.equal(summary.late, 1);
  assert.equal(summary.total, 4);
  assert.equal(summary.absent, 2);
});
