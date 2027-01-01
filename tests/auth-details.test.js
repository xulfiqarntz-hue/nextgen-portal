const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const User = require('../models/User');
const authRouter = require('../routes/auth');

const { sanitizeTeacherDetails, sanitizeStudentDetails } = authRouter._helpers;

test('sanitizeTeacherDetails omits empty studentId so Mongoose validation passes', () => {
  const sanitized = sanitizeTeacherDetails([{
    subjectName: 'ENG',
    startDate: '2026-12-11',
    packageFee: '8000',
    studentId: ''
  }]);

  assert.equal(sanitized.length, 1);
  assert.equal('studentId' in sanitized[0], false);
  assert.equal(sanitized[0].packageFee, 8000);

  const teacher = new User({
    name: 'Mam Iqra Zaman Eng',
    email: 'iq11ng12@example.com',
    password: 'secret',
    role: 'teacher',
    teacherDetails: sanitized
  });
  const validationErr = teacher.validateSync();
  assert.equal(validationErr, undefined);
});

test('sanitizeTeacherDetails keeps valid studentId and rejects malformed non-empty studentId', () => {
  const validId = new mongoose.Types.ObjectId().toString();
  const sanitized = sanitizeTeacherDetails([{
    subjectName: 'Math',
    startDate: '',
    packageFee: '',
    studentId: validId
  }]);

  assert.equal(sanitized[0].studentId, validId);
  assert.equal('startDate' in sanitized[0], false);
  assert.equal(sanitized[0].packageFee, 0);

  assert.throws(() => {
    sanitizeTeacherDetails([{ subjectName: 'Math', studentId: 'not-an-id' }]);
  }, { statusCode: 400 });
});

test('sanitizeStudentDetails omits empty joiningDate and normalizes packageFee', () => {
  const sanitized = sanitizeStudentDetails([{
    subjectName: 'Physics',
    joiningDate: '',
    packageFee: '5000'
  }]);

  assert.equal(sanitized[0].subjectName, 'Physics');
  assert.equal(sanitized[0].packageFee, 5000);
  assert.equal('joiningDate' in sanitized[0], false);
});

test('User model defaults enrollmentStatus to active and accepts stopped or left', () => {
  const activeStudent = new User({
    name: 'Active Student',
    email: 'active@example.com',
    password: 'secret',
    role: 'student'
  });
  assert.equal(activeStudent.enrollmentStatus, 'active');
  assert.equal(activeStudent.validateSync(), undefined);

  const stoppedStudent = new User({
    name: 'Stopped Student',
    email: 'stopped@example.com',
    password: 'secret',
    role: 'student',
    enrollmentStatus: 'stopped'
  });
  assert.equal(stoppedStudent.validateSync(), undefined);

  const leftStudent = new User({
    name: 'Left Student',
    email: 'left@example.com',
    password: 'secret',
    role: 'student',
    enrollmentStatus: 'left'
  });
  assert.equal(leftStudent.validateSync(), undefined);
});
