const express = require('express');
const User = require('../models/User');
const Invoice = require('../models/Invoice');
const Payslip = require('../models/Payslip');
const { getAdvanceMonthlyCycles } = require('../utils/billing-cycles');
const { verifyToken, allowRoles } = require('../middleware/auth');

const router = express.Router();

function monthKey(value) {
  if (!value) return null;
  const match = String(value).trim().match(/^([A-Za-z]+)\s+(\d{4})$/);
  if (!match) return null;
  const parsed = new Date(`${match[1]} 1, ${match[2]} UTC`);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 7);
}

function invoiceIncludesSubject(invoice, subjectName) {
  const normalizedName = String(subjectName || '').trim().toLowerCase();
  if (!normalizedName) return false;
  const subjects = invoice.subjects || [];
  if (subjects.some((subject) => String(subject.name || '').trim().toLowerCase() === normalizedName)) return true;
  return String(invoice.className || '').trim().toLowerCase() === normalizedName;
}

function toLocalUtcMidnight(dateValue, timeZone = 'Asia/Karachi') {
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(date);
    const get = (type) => parts.find((p) => p.type === type)?.value;
    return new Date(`${get('year')}-${get('month')}-${get('day')}T00:00:00.000Z`);
  } catch (_err) {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  }
}

function getStudentUngeneratedInvoices(student, studentInvoices, now = new Date()) {
  if (student.enrollmentStatus === 'stopped' || student.enrollmentStatus === 'left') {
    return [];
  }
  const tz = student.timezone || 'Asia/Karachi';
  const asOf = toLocalUtcMidnight(now, tz) || now;
  const fallbackStart = toLocalUtcMidnight(student.createdAt || now, tz) || asOf;
  const details = (student.studentDetails && student.studentDetails.length > 0)
    ? student.studentDetails
    : [{ subjectName: '', joiningDate: fallbackStart, packageFee: 0 }];

  const dismissedCycles = student.dismissedInvoiceCycles || [];

  const items = [];
  for (const detail of details) {
    const dt = detail.joiningDate ? new Date(detail.joiningDate) : fallbackStart;
    if (isNaN(dt.getTime())) continue;

    const normalizedSubject = String(detail.subjectName || '').trim().toLowerCase();
    const hasSubject = Boolean(normalizedSubject);
    for (const { cycleStart, cycleEnd } of getAdvanceMonthlyCycles(dt, asOf)) {
      const cycleStartKey = cycleStart.toISOString().slice(0, 10);
      const cycleMonthKey = cycleStart.toISOString().slice(0, 7);
      const isDismissed = dismissedCycles.some((entry) =>
        String(entry.subjectName || '').trim().toLowerCase() === normalizedSubject &&
        new Date(entry.cycleStart).toISOString().slice(0, 10) === cycleStartKey
      );
      if (isDismissed) continue;

      const invoiceExists = studentInvoices.some((invoice) => {
        if (hasSubject && !invoiceIncludesSubject(invoice, detail.subjectName)) return false;
        if (invoice.billingPeriodStart) {
          const savedStart = new Date(invoice.billingPeriodStart).toISOString().slice(0, 10);
          return savedStart === cycleStartKey;
        }
        return monthKey(invoice.month) === cycleMonthKey;
      });

      if (!invoiceExists) {
        items.push({
          studentId: student._id,
          studentName: student.name,
          subjectName: detail.subjectName || '',
          startingDate: dt,
          fee: detail.packageFee || 0,
          cycleStart,
          cycleEnd,
          isOngoingCycle: cycleStart <= asOf && asOf < cycleEnd
        });
      }
    }
  }
  return items;
}

function getTeacherUngeneratedPayslips(teacher, teacherPayslips, studentNameMap, now = new Date()) {
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  const dismissedCycles = teacher.dismissedPayslipCycles || [];
  const items = [];

  for (const detail of (teacher.teacherDetails || [])) {
    if (!detail.startDate) continue;
    const dt = new Date(detail.startDate);
    if (isNaN(dt.getTime())) continue;

    const studentIdStr = detail.studentId ? detail.studentId.toString() : '';
    const studentName = (studentIdStr && studentNameMap.get(studentIdStr)) || 'Unknown Student';

    // Determine the most recent cycle that should have been generated.
    // A payslip is due 30 days after the cycle start.
    let monthOffset = -1;
    let targetDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, dt.getDate() + 30);

    if (now.getTime() < targetDate.getTime()) {
      monthOffset = -2;
      targetDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, dt.getDate() + 30);
    }

    if (targetDate.getTime() < dt.getTime()) {
      continue;
    }

    const cycleStart = new Date(now.getFullYear(), now.getMonth() + monthOffset, dt.getDate());
    const cycleStartUtc = new Date(Date.UTC(cycleStart.getFullYear(), cycleStart.getMonth(), cycleStart.getDate()));
    const cycleStartKey = cycleStartUtc.toISOString().slice(0, 10);
    const normalizedSubject = String(detail.subjectName || '').trim().toLowerCase();

    const isDismissed = dismissedCycles.some((entry) =>
      String(entry.subjectName || '').trim().toLowerCase() === normalizedSubject &&
      String(entry.studentId || '') === studentIdStr &&
      new Date(entry.cycleStart).toISOString().slice(0, 10) === cycleStartKey
    );
    if (isDismissed) continue;

    const startOfDay = new Date(Date.UTC(cycleStart.getFullYear(), cycleStart.getMonth(), cycleStart.getDate() - 1, 0, 0, 0));
    const endOfDay = new Date(Date.UTC(cycleStart.getFullYear(), cycleStart.getMonth(), cycleStart.getDate() + 1, 23, 59, 59, 999));

    const slipsInWindow = teacherPayslips.filter((slip) => {
      if (slip.billingPeriodStart) {
        const bps = new Date(slip.billingPeriodStart);
        return bps >= startOfDay && bps <= endOfDay;
      }
      const created = new Date(slip.createdAt);
      return created >= startOfMonth && created <= endOfMonth;
    });

    const slipExists = slipsInWindow.some((s) => s.amount === detail.packageFee) || slipsInWindow.length > 0;
    if (!slipExists) {
      items.push({
        teacherId: teacher._id,
        teacherName: teacher.name,
        studentId: studentIdStr,
        studentName,
        subjectName: detail.subjectName,
        startingDate: dt,
        fee: detail.packageFee,
        targetDate,
        cycleStart: cycleStartUtc
      });
    }
  }
  return items;
}

router.get('/billing-overview', verifyToken, allowRoles('mainadmin', 'subadmin'), async (req, res) => {
  try {
    const unpaidInvoices = await Invoice.find({ status: 'unpaid' }).populate('student', 'name email').populate('teacher', 'name email').sort({ createdAt: -1 });
    const unpaidPayslips = await Payslip.find({ status: 'unpaid' }).populate('teacher', 'name email').sort({ createdAt: -1 });
    
    // Logic for finding ungenerated invoices/payslips
    const now = new Date();
    
    const students = await User.find({ role: 'student' });
    const teachers = await User.find({ role: 'teacher' });
    const invoices = await Invoice.find().select('student subjects className month billingPeriodStart');
    const payslips = await Payslip.find().select('teacher amount billingPeriodStart createdAt');
    const studentNameMap = new Map(students.map((s) => [s._id.toString(), s.name]));

    let ungeneratedInvoices = [];
    let ungeneratedPayslips = [];

    // Check students (advance billing: cycle is due as soon as it starts)
    for (const student of students) {
      const studentInvoices = invoices.filter((invoice) => invoice.student.toString() === student._id.toString());
      ungeneratedInvoices.push(...getStudentUngeneratedInvoices(student, studentInvoices, now));
    }

    // Check teachers
    for (const teacher of teachers) {
      const teacherPayslips = payslips.filter((slip) => slip.teacher.toString() === teacher._id.toString());
      ungeneratedPayslips.push(...getTeacherUngeneratedPayslips(teacher, teacherPayslips, studentNameMap, now));
    }

    res.json({
      unpaidInvoices,
      unpaidPayslips,
      ungeneratedInvoices,
      ungeneratedPayslips
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function dismissUserCycleNotification({ userId, expectedRole, fieldName, isSameEntry, newEntry }) {
  const user = await User.findById(userId);
  if (!user || user.role !== expectedRole) {
    return { status: 404, error: `${expectedRole === 'student' ? 'Student' : 'Teacher'} not found.` };
  }
  const existing = user[fieldName] || [];
  if (!existing.some(isSameEntry)) {
    user[fieldName] = existing;
    user[fieldName].push(newEntry);
    await user.save();
  }
  return { status: 200 };
}

function normalizeDismissCycleDate(cycleStart) {
  const parsedStart = new Date(cycleStart);
  if (Number.isNaN(parsedStart.getTime())) return null;
  return new Date(`${parsedStart.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

router.post('/ungenerated-invoices/dismiss', verifyToken, allowRoles('mainadmin', 'subadmin'), async (req, res) => {
  try {
    const { studentId, subjectName, cycleStart } = req.body;
    if (!studentId || !cycleStart) {
      return res.status(400).json({ error: 'studentId and cycleStart are required.' });
    }
    const normalizedCycleStart = normalizeDismissCycleDate(cycleStart);
    if (!normalizedCycleStart) {
      return res.status(400).json({ error: 'Invalid cycleStart.' });
    }

    const normalizedSubject = String(subjectName || '').trim();
    const cycleKey = normalizedCycleStart.toISOString().slice(0, 10);
    const result = await dismissUserCycleNotification({
      userId: studentId,
      expectedRole: 'student',
      fieldName: 'dismissedInvoiceCycles',
      isSameEntry: (entry) =>
        String(entry.subjectName || '').trim().toLowerCase() === normalizedSubject.toLowerCase() &&
        new Date(entry.cycleStart).toISOString().slice(0, 10) === cycleKey,
      newEntry: { subjectName: normalizedSubject, cycleStart: normalizedCycleStart }
    });

    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json({ message: 'Notification deleted.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/ungenerated-payslips/dismiss', verifyToken, allowRoles('mainadmin', 'subadmin'), async (req, res) => {
  try {
    const { teacherId, studentId, subjectName, cycleStart } = req.body;
    if (!teacherId || !cycleStart) {
      return res.status(400).json({ error: 'teacherId and cycleStart are required.' });
    }
    const normalizedCycleStart = normalizeDismissCycleDate(cycleStart);
    if (!normalizedCycleStart) {
      return res.status(400).json({ error: 'Invalid cycleStart.' });
    }

    const normalizedSubject = String(subjectName || '').trim();
    const normalizedStudentId = String(studentId || '').trim();
    const cycleKey = normalizedCycleStart.toISOString().slice(0, 10);
    const result = await dismissUserCycleNotification({
      userId: teacherId,
      expectedRole: 'teacher',
      fieldName: 'dismissedPayslipCycles',
      isSameEntry: (entry) =>
        String(entry.subjectName || '').trim().toLowerCase() === normalizedSubject.toLowerCase() &&
        String(entry.studentId || '') === normalizedStudentId &&
        new Date(entry.cycleStart).toISOString().slice(0, 10) === cycleKey,
      newEntry: {
        subjectName: normalizedSubject,
        ...(normalizedStudentId ? { studentId: normalizedStudentId } : {}),
        cycleStart: normalizedCycleStart
      }
    });

    if (result.error) return res.status(result.status).json({ error: result.error });
    res.json({ message: 'Notification deleted.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router._helpers = { getStudentUngeneratedInvoices, getTeacherUngeneratedPayslips, toLocalUtcMidnight };

module.exports = router;
