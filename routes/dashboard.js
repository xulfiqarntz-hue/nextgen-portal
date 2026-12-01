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

router.get('/billing-overview', verifyToken, allowRoles('mainadmin', 'subadmin'), async (req, res) => {
  try {
    const unpaidInvoices = await Invoice.find({ status: 'unpaid' }).populate('student', 'name email').populate('teacher', 'name email').sort({ createdAt: -1 });
    const unpaidPayslips = await Payslip.find({ status: 'unpaid' }).populate('teacher', 'name email').sort({ createdAt: -1 });
    
    // Logic for finding ungenerated invoices/payslips
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    
    const students = await User.find({ role: 'student' });
    const teachers = await User.find({ role: 'teacher' });
    const invoices = await Invoice.find().select('student subjects className month billingPeriodStart');

    let ungeneratedInvoices = [];
    let ungeneratedPayslips = [];

    // Check students (advance billing: cycle is due as soon as it starts)
    for (const student of students) {
      const studentInvoices = invoices.filter((invoice) => invoice.student.toString() === student._id.toString());
      ungeneratedInvoices.push(...getStudentUngeneratedInvoices(student, studentInvoices, now));
    }

    // Check teachers
    for (const teacher of teachers) {
      if (teacher.teacherDetails && teacher.teacherDetails.length > 0) {
        for (const detail of teacher.teacherDetails) {
          if (!detail.startDate) continue;
          const dt = new Date(detail.startDate);
          if (isNaN(dt.getTime())) continue;
          
          const studentNameObj = await User.findById(detail.studentId).select('name');
          const studentName = studentNameObj ? studentNameObj.name : 'Unknown Student';

          // Determine the most recent cycle that should have been generated.
          // A payslip is due 30 days after the cycle start.
          let monthOffset = -1;
          let targetDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, dt.getDate() + 30);
          
          if (now.getTime() < targetDate.getTime()) {
             // Current month's 30-day cycle hasn't finished yet, check previous month's
             monthOffset = -2;
             targetDate = new Date(now.getFullYear(), now.getMonth() + monthOffset, dt.getDate() + 30);
          }
          
          if (targetDate.getTime() < dt.getTime()) {
             // It hasn't even been 30 days since the class started
             continue;
          }

          // The billing cycle start date for this target date
          const cycleStart = new Date(now.getFullYear(), now.getMonth() + monthOffset, dt.getDate());
          
          // Timezone safe window: +/- 1.5 days around the expected cycle start date
          const startOfDay = new Date(Date.UTC(cycleStart.getFullYear(), cycleStart.getMonth(), cycleStart.getDate() - 1, 0, 0, 0));
          const endOfDay = new Date(Date.UTC(cycleStart.getFullYear(), cycleStart.getMonth(), cycleStart.getDate() + 1, 23, 59, 59, 999));
          
          // Since payslips don't have subjectName, we rely on the target date window. 
          const slipsInWindow = await Payslip.find({ 
            teacher: teacher._id,
            $or: [
              { billingPeriodStart: { $gte: startOfDay, $lte: endOfDay } },
              { createdAt: { $gte: startOfMonth, $lte: endOfMonth }, billingPeriodStart: null }
            ]
          });

          let slipExists = false;
          // Simple heuristic: if we have a payslip with gross amount == packageFee, it's a match.
          const matchByFee = slipsInWindow.find(s => s.amount === detail.packageFee);
          if (matchByFee) slipExists = true;
          else if (slipsInWindow.length > 0) slipExists = true; // fallback

          if (!slipExists) {
            ungeneratedPayslips.push({
              teacherId: teacher._id,
              teacherName: teacher.name,
              studentName: studentName,
              subjectName: detail.subjectName,
              startingDate: dt,
              fee: detail.packageFee,
              targetDate: targetDate
            });
          }
        }
      }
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

router.post('/ungenerated-invoices/dismiss', verifyToken, allowRoles('mainadmin', 'subadmin'), async (req, res) => {
  try {
    const { studentId, subjectName, cycleStart } = req.body;
    if (!studentId || !cycleStart) {
      return res.status(400).json({ error: 'studentId and cycleStart are required.' });
    }

    const parsedStart = new Date(cycleStart);
    if (Number.isNaN(parsedStart.getTime())) {
      return res.status(400).json({ error: 'Invalid cycleStart.' });
    }

    const normalizedCycleStart = new Date(`${parsedStart.toISOString().slice(0, 10)}T00:00:00.000Z`);
    const normalizedSubject = String(subjectName || '').trim();

    const student = await User.findById(studentId);
    if (!student || student.role !== 'student') {
      return res.status(404).json({ error: 'Student not found.' });
    }

    const cycleKey = normalizedCycleStart.toISOString().slice(0, 10);
    const alreadyDismissed = (student.dismissedInvoiceCycles || []).some((entry) =>
      String(entry.subjectName || '').trim().toLowerCase() === normalizedSubject.toLowerCase() &&
      new Date(entry.cycleStart).toISOString().slice(0, 10) === cycleKey
    );

    if (!alreadyDismissed) {
      student.dismissedInvoiceCycles = student.dismissedInvoiceCycles || [];
      student.dismissedInvoiceCycles.push({
        subjectName: normalizedSubject,
        cycleStart: normalizedCycleStart
      });
      await student.save();
    }

    res.json({ message: 'Notification deleted.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router._helpers = { getStudentUngeneratedInvoices, toLocalUtcMidnight };

module.exports = router;
