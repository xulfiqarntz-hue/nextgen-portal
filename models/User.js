const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: {
    type: String,
    enum: ['mainadmin', 'subadmin', 'teacher', 'student'],
    required: true
  },
  assignedTeachers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  assignedStudents: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  studentDetails: [{
    subjectName: { type: String },
    joiningDate: { type: Date },
    packageFee: { type: Number }
  }],
  dismissedInvoiceCycles: [{
    subjectName: { type: String, default: '' },
    cycleStart: { type: Date, required: true }
  }],
  dismissedPayslipCycles: [{
    subjectName: { type: String, default: '' },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    cycleStart: { type: Date, required: true }
  }],
  teacherDetails: [{
    subjectName: { type: String },
    startDate: { type: Date },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    packageFee: { type: Number }
  }],
  profilePicture: { type: String, default: '' },
  timezone: { type: String, default: 'Asia/Karachi' },
  enrollmentStatus: {
    type: String,
    enum: ['active', 'stopped', 'left'],
    default: 'active'
  }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
