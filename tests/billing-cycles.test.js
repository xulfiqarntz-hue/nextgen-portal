const test = require('node:test');
const assert = require('node:assert/strict');

const { getCompletedMonthlyCycles, getAdvanceMonthlyCycles } = require('../utils/billing-cycles');
const dashboardRouter = require('../routes/dashboard');

const { getStudentUngeneratedInvoices, getTeacherUngeneratedPayslips } = dashboardRouter._helpers;

test('getAdvanceMonthlyCycles starts Cycle 1 immediately on start date', () => {
  const cycles = getAdvanceMonthlyCycles('2026-12-01', new Date('2026-12-01T00:00:00.000Z'));
  assert.equal(cycles.length, 1);
  assert.equal(cycles[0].cycleStart.toISOString().slice(0, 10), '2026-12-01');
  assert.equal(cycles[0].cycleEnd.toISOString().slice(0, 10), '2027-01-01');
});

test('getAdvanceMonthlyCycles opens Cycle 2 as soon as the second month starts', () => {
  const cycles = getAdvanceMonthlyCycles('2026-12-01', new Date('2027-01-01T12:00:00.000Z'));
  assert.equal(cycles.length, 2);
  assert.equal(cycles[0].cycleStart.toISOString().slice(0, 10), '2026-12-01');
  assert.equal(cycles[1].cycleStart.toISOString().slice(0, 10), '2027-01-01');
  assert.equal(cycles[1].cycleEnd.toISOString().slice(0, 10), '2027-02-01');
});

test('getAdvanceMonthlyCycles clamps end-of-month joining dates properly', () => {
  const cycles = getAdvanceMonthlyCycles('2026-01-31', new Date('2026-03-01T00:00:00.000Z'));
  assert.equal(cycles.length, 2);
  assert.equal(cycles[0].cycleStart.toISOString().slice(0, 10), '2026-01-31');
  assert.equal(cycles[0].cycleEnd.toISOString().slice(0, 10), '2026-02-28');
  assert.equal(cycles[1].cycleStart.toISOString().slice(0, 10), '2026-02-28');
  assert.equal(cycles[1].cycleEnd.toISOString().slice(0, 10), '2026-03-31');
});

test('getCompletedMonthlyCycles still requires cycleEnd <= now', () => {
  const cycles = getCompletedMonthlyCycles('2026-12-01', new Date('2026-12-15T00:00:00.000Z'));
  assert.equal(cycles.length, 0);
});

test('newly added student without studentDetails immediately gets an ungenerated advance invoice', () => {
  const student = {
    _id: 'stu1',
    name: 'Aelia Zehra',
    timezone: 'Asia/Karachi',
    createdAt: new Date('2026-12-01T14:30:00.000Z'), // 19:30 PKT on Dec 1
    studentDetails: []
  };
  const now = new Date('2026-12-01T14:35:00.000Z');
  const items = getStudentUngeneratedInvoices(student, [], now);

  assert.equal(items.length, 1);
  assert.equal(items[0].studentName, 'Aelia Zehra');
  assert.equal(items[0].isOngoingCycle, true);
  assert.equal(new Date(items[0].cycleStart).toISOString().slice(0, 10), '2026-12-01');
  assert.equal(new Date(items[0].cycleEnd).toISOString().slice(0, 10), '2027-01-01');
});

test('student with joiningDate today in PKT gets advance invoice immediately even before 05:00 PKT UTC rollover', () => {
  const student = {
    _id: 'stu2',
    name: 'Aelia Zehra',
    timezone: 'Asia/Karachi',
    studentDetails: [{
      subjectName: 'Mathematics',
      joiningDate: new Date('2026-12-01T00:00:00.000Z'),
      packageFee: 5000
    }]
  };
  // 02:00 AM PKT on Dec 1 == 21:00 UTC on Nov 30
  const now = new Date('2026-11-30T21:00:00.000Z');
  const items = getStudentUngeneratedInvoices(student, [], now);

  assert.equal(items.length, 1);
  assert.equal(items[0].subjectName, 'Mathematics');
  assert.equal(items[0].fee, 5000);
});

test('generating invoice for the advance cycle clears it from ungeneratedInvoices', () => {
  const student = {
    _id: 'stu3',
    name: 'Aelia Zehra',
    timezone: 'Asia/Karachi',
    studentDetails: [{
      subjectName: 'Mathematics',
      joiningDate: new Date('2026-12-01T00:00:00.000Z'),
      packageFee: 5000
    }]
  };
  const invoices = [{
    student: 'stu3',
    subjects: [{ name: 'Mathematics', amount: 5000 }],
    month: 'December 2026',
    billingPeriodStart: new Date('2026-12-01T00:00:00.000Z')
  }];

  const decItems = getStudentUngeneratedInvoices(student, invoices, new Date('2026-12-10T10:00:00.000Z'));
  assert.equal(decItems.length, 0);

  // Next cycle becomes due on Jan 1
  const janItems = getStudentUngeneratedInvoices(student, invoices, new Date('2027-01-01T10:00:00.000Z'));
  assert.equal(janItems.length, 1);
  assert.equal(janItems[0].isOngoingCycle, true);
  assert.equal(new Date(janItems[0].cycleStart).toISOString().slice(0, 10), '2027-01-01');
});

test('past ungenerated cycle has isOngoingCycle=false while active ongoing cycle has isOngoingCycle=true', () => {
  const student = {
    _id: 'stu4',
    name: 'Test Student',
    timezone: 'Asia/Karachi',
    studentDetails: [{
      subjectName: 'Physics',
      joiningDate: new Date('2026-10-15T00:00:00.000Z'),
      packageFee: 4000
    }]
  };
  const items = getStudentUngeneratedInvoices(student, [], new Date('2026-12-01T10:00:00.000Z'));
  assert.equal(items.length, 2);
  assert.equal(items[0].isOngoingCycle, false);
  assert.equal(new Date(items[0].cycleStart).toISOString().slice(0, 10), '2026-10-15');
  assert.equal(items[1].isOngoingCycle, true);
  assert.equal(new Date(items[1].cycleStart).toISOString().slice(0, 10), '2026-11-15');
});

test('future joiningDate whose cycle has not been reached yet produces no ungenerated invoice notification', () => {
  const student = {
    _id: 'stu5',
    name: 'Future Student',
    timezone: 'Asia/Karachi',
    studentDetails: [{
      subjectName: 'Chemistry',
      joiningDate: new Date('2026-12-10T00:00:00.000Z'),
      packageFee: 3500
    }]
  };
  const items = getStudentUngeneratedInvoices(student, [], new Date('2026-12-01T10:00:00.000Z'));
  assert.equal(items.length, 0);
});

test('dismissed invoice cycle notification is excluded while future cycles still notify', () => {
  const student = {
    _id: 'stu6',
    name: 'Aelia Zehra',
    timezone: 'Asia/Karachi',
    studentDetails: [{
      subjectName: 'Mathematics',
      joiningDate: new Date('2026-12-01T00:00:00.000Z'),
      packageFee: 5000
    }],
    dismissedInvoiceCycles: [{
      subjectName: 'Mathematics',
      cycleStart: new Date('2026-12-01T00:00:00.000Z')
    }]
  };

  const decItems = getStudentUngeneratedInvoices(student, [], new Date('2026-12-10T10:00:00.000Z'));
  assert.equal(decItems.length, 0);

  const janItems = getStudentUngeneratedInvoices(student, [], new Date('2027-01-01T10:00:00.000Z'));
  assert.equal(janItems.length, 1);
  assert.equal(new Date(janItems[0].cycleStart).toISOString().slice(0, 10), '2027-01-01');
});

test('dismissed payslip cycle notification is excluded from ungeneratedPayslips', () => {
  const teacher = {
    _id: 'teach1',
    name: 'Sir Ali',
    teacherDetails: [{
      subjectName: 'Physics',
      studentId: 'stu6',
      startDate: new Date(2026, 9, 10),
      packageFee: 3000
    }],
    dismissedPayslipCycles: []
  };
  const studentMap = new Map([['stu6', 'Aelia Zehra']]);
  const now = new Date(2026, 11, 1); // Dec 1, 2026

  const activeItems = getTeacherUngeneratedPayslips(teacher, [], studentMap, now);
  assert.equal(activeItems.length, 1);
  assert.equal(activeItems[0].teacherName, 'Sir Ali');

  teacher.dismissedPayslipCycles = [{
    subjectName: 'Physics',
    studentId: 'stu6',
    cycleStart: activeItems[0].cycleStart
  }];
  const afterDismiss = getTeacherUngeneratedPayslips(teacher, [], studentMap, now);
  assert.equal(afterDismiss.length, 0);
});

test('students marked stopped or left do not generate ungenerated invoice notifications', () => {
  const baseStudent = {
    _id: 'stu7',
    name: 'Stopped Student',
    timezone: 'Asia/Karachi',
    studentDetails: [{
      subjectName: 'Mathematics',
      joiningDate: new Date('2026-12-01T00:00:00.000Z'),
      packageFee: 5000
    }]
  };
  const now = new Date('2027-01-01T10:00:00.000Z');

  assert.equal(getStudentUngeneratedInvoices({ ...baseStudent, enrollmentStatus: 'active' }, [], now).length, 2);
  assert.equal(getStudentUngeneratedInvoices({ ...baseStudent, enrollmentStatus: 'stopped' }, [], now).length, 0);
  assert.equal(getStudentUngeneratedInvoices({ ...baseStudent, enrollmentStatus: 'left' }, [], now).length, 0);
});
