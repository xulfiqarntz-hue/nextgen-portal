(function () {
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function getLocalTodayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function formatCycleMonthLabel(cycleStartIso) {
    if (!cycleStartIso) return '';
    const dt = new Date(`${cycleStartIso}T00:00:00.000Z`);
    if (Number.isNaN(dt.getTime())) return '';
    return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  }

  function bindDelegatedClick(element, handler) {
    if (!element || element.dataset.boundActions) return;
    element.dataset.boundActions = 'true';
    element.addEventListener('click', handler);
  }

  async function deleteWithConfirm(confirmText, url, options, onSuccess) {
    if (!confirm(confirmText)) return;
    try {
      const res = await fetch(url, {
        ...options,
        headers: {
          'Authorization': 'Bearer ' + token,
          ...(options && options.headers ? options.headers : {})
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete request failed.');
      await onSuccess();
    } catch (err) {
      alert(err.message || 'Delete request failed.');
    }
  }

  function renderDeleteButton(attrs) {
    const attrStr = Object.entries(attrs)
      .map(function (pair) { return `${pair[0]}="${escapeHtml(pair[1])}"`; })
      .join(' ');
    return `<button type="button" class="button-secondary" style="padding:4px 9px; font-size:0.75rem; background:#ef4444; color:#fff; border-color:#ef4444; flex-shrink:0;" ${attrStr}>Delete</button>`;
  }

  window.invoiceCycleLoadError = null;

  window.getLocalTodayIso = getLocalTodayIso;

  window.loadDashboardBillingOverview = async function loadDashboardBillingOverview() {
    window.ungeneratedInvoices = null;
    function bindDelegatedClick(element, handler) {
    if (!element || element.dataset.boundActions) return;
    element.dataset.boundActions = 'true';
    element.addEventListener('click', handler);
  }

  async function deleteWithConfirm(confirmText, url, options, onSuccess) {
    if (!confirm(confirmText)) return;
    try {
      const res = await fetch(url, {
        ...options,
        headers: {
          'Authorization': 'Bearer ' + token,
          ...(options && options.headers ? options.headers : {})
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete request failed.');
      await onSuccess();
    } catch (err) {
      alert(err.message || 'Delete request failed.');
    }
  }

  function renderDeleteButton(attrs) {
    const attrStr = Object.entries(attrs)
      .map(function (pair) { return `${pair[0]}="${escapeHtml(pair[1])}"`; })
      .join(' ');
    return `<button type="button" class="button-secondary" style="padding:4px 9px; font-size:0.75rem; background:#ef4444; color:#fff; border-color:#ef4444; flex-shrink:0;" ${attrStr}>Delete</button>`;
  }

  window.invoiceCycleLoadError = null;
    window.populateInvoiceCycles();
    try {
      const res = await fetch('/api/dashboard/billing-overview', {
        headers: { 'Authorization': 'Bearer ' + token }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to load billing cycles.');
      window.ungeneratedInvoices = data.ungeneratedInvoices || [];

      const uiList = document.getElementById('unpaidInvoicesList');
      if (uiList) {
        bindDelegatedClick(uiList, function (event) {
          const btn = event.target.closest('button[data-action="delete-invoice"]');
          if (!btn) return;
          const label = btn.dataset.label || 'this invoice';
          deleteWithConfirm(
            `Permanently delete unpaid invoice for ${label}?`,
            '/api/invoices/' + encodeURIComponent(btn.dataset.id),
            { method: 'DELETE' },
            async function () {
              await Promise.all([
                typeof loadInvoices === 'function' ? loadInvoices() : Promise.resolve(),
                window.loadDashboardBillingOverview(),
                typeof loadDashboardStats === 'function' ? loadDashboardStats() : Promise.resolve()
              ]);
            }
          );
        });
        uiList.innerHTML = '';
        (data.unpaidInvoices || []).forEach(function (inv) {
          const label = `${inv.student?.name || 'Student'} - ${inv.month} (${inv.total} Rs)`;
          uiList.innerHTML += `<div style="padding:8px; border-bottom:1px solid var(--border); display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <span>${escapeHtml(label)}</span>
            ${renderDeleteButton({ 'data-action': 'delete-invoice', 'data-id': inv._id, 'data-label': label })}
          </div>`;
        });
        if (!data.unpaidInvoices?.length) {
          uiList.innerHTML = '<div style="color:var(--muted)">All paid</div>';
        }
      }

      const upList = document.getElementById('unpaidPayslipsList');
      if (upList) {
        bindDelegatedClick(upList, function (event) {
          const btn = event.target.closest('button[data-action="delete-payslip"]');
          if (!btn) return;
          const label = btn.dataset.label || 'this payslip';
          deleteWithConfirm(
            `Permanently delete unpaid payslip for ${label}?`,
            '/api/payslips/' + encodeURIComponent(btn.dataset.id),
            { method: 'DELETE' },
            async function () {
              await Promise.all([
                typeof loadPayslips === 'function' ? loadPayslips() : Promise.resolve(),
                window.loadDashboardBillingOverview(),
                typeof loadDashboardStats === 'function' ? loadDashboardStats() : Promise.resolve()
              ]);
            }
          );
        });
        upList.innerHTML = '';
        (data.unpaidPayslips || []).forEach(function (ps) {
          const label = `${ps.teacher?.name || 'Teacher'} - ${ps.month} (${ps.totalSalary} Rs)`;
          upList.innerHTML += `<div style="padding:8px; border-bottom:1px solid var(--border); display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <span>${escapeHtml(label)}</span>
            ${renderDeleteButton({ 'data-action': 'delete-payslip', 'data-id': ps._id, 'data-label': label })}
          </div>`;
        });
        if (!data.unpaidPayslips?.length) {
          upList.innerHTML = '<div style="color:var(--muted)">All paid</div>';
        }
      }

      const ugiList = document.getElementById('ungeneratedInvoicesList');
      if (ugiList) {
        if (!ugiList.dataset.boundActions) {
          ugiList.dataset.boundActions = 'true';
          ugiList.addEventListener('click', function (event) {
            const btn = event.target.closest('button[data-action]');
            if (!btn) return;
            const studentId = btn.dataset.studentId || '';
            const cycleStart = btn.dataset.cycleStart || '';
            const subjectName = btn.dataset.subjectName || '';
            if (btn.dataset.action === 'generate') {
              window.openAdvanceInvoiceForm(studentId, cycleStart);
            } else if (btn.dataset.action === 'delete') {
              window.deleteUngeneratedInvoiceNotification(studentId, subjectName, cycleStart, btn.dataset.studentName || '');
            }
          });
        }
        ugiList.innerHTML = '';
        (data.ungeneratedInvoices || []).forEach(function (item) {
          const cycleStartIso = new Date(item.cycleStart).toISOString().slice(0, 10);
          ugiList.innerHTML += `<div style="padding:8px; border-bottom:1px solid var(--border); font-size:0.85rem; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <strong>${escapeHtml(item.studentName)}</strong>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="button-primary" style="padding:5px 10px; font-size:0.78rem;" data-action="generate" data-student-id="${escapeHtml(item.studentId)}" data-cycle-start="${escapeHtml(cycleStartIso)}">Generate Invoice</button>
              <button type="button" class="button-secondary" style="padding:5px 10px; font-size:0.78rem; background:#ef4444; color:#fff; border-color:#ef4444;" data-action="delete" data-student-id="${escapeHtml(item.studentId)}" data-subject-name="${escapeHtml(item.subjectName || '')}" data-cycle-start="${escapeHtml(cycleStartIso)}" data-student-name="${escapeHtml(item.studentName || '')}">Delete</button>
            </div>
          </div>`;
        });
        if (!data.ungeneratedInvoices?.length) {
          ugiList.innerHTML = '<div style="color:var(--muted)">All up to date</div>';
        }
      }

      const ugpList = document.getElementById('ungeneratedPayslipsList');
      if (ugpList) {
        bindDelegatedClick(ugpList, function (event) {
          const btn = event.target.closest('button[data-action="dismiss-payslip"]');
          if (!btn) return;
          const label = `${btn.dataset.teacherName || 'Teacher'} (${btn.dataset.studentName || 'Student'})`;
          deleteWithConfirm(
            `Delete ungenerated payslip notification for ${label}?`,
            '/api/dashboard/ungenerated-payslips/dismiss',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                teacherId: btn.dataset.teacherId || '',
                studentId: btn.dataset.studentId || '',
                subjectName: btn.dataset.subjectName || '',
                cycleStart: btn.dataset.cycleStart || ''
              })
            },
            window.loadDashboardBillingOverview
          );
        });
        ugpList.innerHTML = '';
        (data.ungeneratedPayslips || []).forEach(function (item) {
          const dateStr = new Date(item.startingDate).toLocaleDateString();
          const cycleStartIso = item.cycleStart ? new Date(item.cycleStart).toISOString().slice(0, 10) : '';
          ugpList.innerHTML += `<div style="padding:8px; border-bottom:1px solid var(--border); font-size:0.85rem; display:flex; align-items:flex-start; justify-content:space-between; gap:8px;">
            <div>
              <strong>${escapeHtml(item.teacherName)}</strong> (for ${escapeHtml(item.studentName)})<br>
              Class: ${escapeHtml(item.subjectName || 'N/A')}<br>
              Start Date: ${escapeHtml(dateStr)}<br>
              Fee: ${escapeHtml(item.fee || 0)} Rs
            </div>
            ${renderDeleteButton({
              'data-action': 'dismiss-payslip',
              'data-teacher-id': item.teacherId || '',
              'data-student-id': item.studentId || '',
              'data-subject-name': item.subjectName || '',
              'data-cycle-start': cycleStartIso,
              'data-teacher-name': item.teacherName || '',
              'data-student-name': item.studentName || ''
            })}
          </div>`;
        });
        if (!data.ungeneratedPayslips?.length) {
          ugpList.innerHTML = '<div style="color:var(--muted)">All up to date</div>';
        }
      }

      window.populateInvoiceCycles();
    } catch (err) {
      window.invoiceCycleLoadError = err.message || 'Unable to load billing cycles.';
      window.ungeneratedInvoices = [];
      const list = document.getElementById('ungeneratedInvoicesList');
      if (list) list.textContent = window.invoiceCycleLoadError;
      window.populateInvoiceCycles();
      console.error(err);
    }
  };

  window.populateInvoiceCycles = function populateInvoiceCycles() {
    const studentSelect = document.getElementById('invoiceStudentSelect');
    const cycleSelect = document.getElementById('invoiceCycleSelect');
    if (!studentSelect || !cycleSelect) return;

    const studentId = studentSelect.value;
    cycleSelect.innerHTML = '<option value="">Select Cycle</option>';
    if (!studentId) {
      window.populateInvoiceSubjects();
      return;
    }

    function addUnavailableOption(message) {
      cycleSelect.innerHTML = '';
      const option = document.createElement('option');
      option.value = '';
      option.textContent = message;
      option.disabled = true;
      option.selected = true;
      cycleSelect.appendChild(option);
    }

    if (window.invoiceCycleLoadError) {
      addUnavailableOption('Billing cycles failed to load');
      return;
    }
    if (!Array.isArray(window.ungeneratedInvoices)) {
      addUnavailableOption('Loading billing cycles...');
      return;
    }

    const cycles = window.ungeneratedInvoices.filter(function (item) {
      return String(item.studentId) === studentId;
    });

    if (!cycles.length) {
      addUnavailableOption('No advance invoice cycles are due');
      window.populateInvoiceSubjects();
      return;
    }

    const groupedCycles = new Map();
    cycles.forEach(function (item) {
      const cycleStart = new Date(item.cycleStart).toISOString().slice(0, 10);
      if (!groupedCycles.has(cycleStart)) {
        groupedCycles.set(cycleStart, { cycleEnd: item.cycleEnd, subjects: [] });
      }
      if (item.subjectName) {
        groupedCycles.get(cycleStart).subjects.push(item.subjectName);
      }
    });

    groupedCycles.forEach(function (cycle, cycleStart) {
      const option = document.createElement('option');
      option.value = cycleStart;
      const startLabel = new Date(`${cycleStart}T00:00:00Z`).toLocaleDateString();
      const endLabel = new Date(cycle.cycleEnd).toLocaleDateString();
      const subjectText = [...new Set(cycle.subjects)].join(', ') || 'Advance Cycle';
      option.textContent = `${startLabel} - ${endLabel} (${subjectText})`;
      cycleSelect.appendChild(option);
    });

    window.populateInvoiceSubjects();
  };

  window.populateInvoiceSubjects = function populateInvoiceSubjects() {
    const studentSelect = document.getElementById('invoiceStudentSelect');
    const cycleSelect = document.getElementById('invoiceCycleSelect');
    if (!studentSelect || !cycleSelect) return;

    const studentId = studentSelect.value;
    const cycleStart = cycleSelect.value;
    const cycleItems = (window.ungeneratedInvoices || []).filter(function (item) {
      return String(item.studentId) === studentId &&
        new Date(item.cycleStart).toISOString().slice(0, 10) === cycleStart;
    });

    for (let index = 1; index <= 4; index++) {
      const item = cycleItems[index - 1];
      const nameEl = document.getElementById('invSub' + index + 'Name');
      const amtEl = document.getElementById('invSub' + index + 'Amt');
      if (nameEl) nameEl.value = item ? (item.subjectName || '') : '';
      if (amtEl) amtEl.value = item && item.fee ? item.fee : '';
    }

    const monthInput = document.getElementById('invoiceMonth');
    if (monthInput && cycleStart && (!monthInput.value.trim() || monthInput.dataset.autoFilled === 'true')) {
      monthInput.value = formatCycleMonthLabel(cycleStart);
      monthInput.dataset.autoFilled = 'true';
    }
  };

  window.deleteUngeneratedInvoiceNotification = async function deleteUngeneratedInvoiceNotification(studentId, subjectName, cycleStart, studentName) {
    const label = studentName ? `${studentName} (${cycleStart})` : cycleStart;
    if (!confirm(`Delete ungenerated invoice notification for ${label}?`)) return;
    try {
      const res = await fetch('/api/dashboard/ungenerated-invoices/dismiss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify({ studentId, subjectName, cycleStart })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to delete notification.');
      await window.loadDashboardBillingOverview();
    } catch (err) {
      alert(err.message || 'Unable to delete notification.');
    }
  };

  window.openAdvanceInvoiceForm = function openAdvanceInvoiceForm(studentId, cycleStart) {
    if (typeof selectTab === 'function') {
      selectTab('invoices');
    }
    const studentSelect = document.getElementById('invoiceStudentSelect');
    const cycleSelect = document.getElementById('invoiceCycleSelect');
    if (studentSelect) {
      studentSelect.value = studentId;
      window.populateInvoiceCycles();
    }
    if (cycleSelect && cycleStart) {
      cycleSelect.value = cycleStart;
      window.populateInvoiceSubjects();
    }
    const section = document.getElementById('invoices');
    if (section && typeof section.scrollIntoView === 'function') {
      section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  window.createInvoice = async function createInvoice() {
    const studentId = document.getElementById('invoiceStudentSelect').value;
    const cycleStart = document.getElementById('invoiceCycleSelect').value;
    const teacherId = null;
    const month = document.getElementById('invoiceMonth').value.trim();

    const subjects = [];
    for (let i = 1; i <= 4; i++) {
      const sName = document.getElementById('invSub' + i + 'Name').value.trim();
      const sAmt = document.getElementById('invSub' + i + 'Amt').value.trim();
      if (sName && sAmt !== '') {
        subjects.push({ name: sName, amount: Number(sAmt) });
      }
    }

    const discount = document.getElementById('invoiceDiscount').value.trim();
    const arrears = document.getElementById('invoiceArrears').value.trim();
    const bankAccountNo = document.getElementById('invoiceBankAccount').value.trim();
    const bankName = document.getElementById('invoiceBankName').value.trim();
    const ibanNo = document.getElementById('invoiceIbanNo').value.trim();
    const accountTitle = document.getElementById('invoiceAccountTitle').value.trim();
    const classElement = document.getElementById('invoiceClass');
    const className = classElement ? classElement.value.trim() : '';
    const msgEl = document.getElementById('invoiceMsg');

    msgEl.innerText = '';
    if (!studentId || !month || subjects.length === 0 || !cycleStart) {
      msgEl.innerText = 'Student, cycle, month, and at least one subject with amount are required.';
      return;
    }

    try {
      const selectedCycle = (window.ungeneratedInvoices || []).find(function (item) {
        return String(item.studentId) === studentId &&
          new Date(item.cycleStart).toISOString().slice(0, 10) === cycleStart;
      });
      if (!selectedCycle) {
        msgEl.innerText = 'This billing cycle is no longer outstanding. Refresh the dashboard and try again.';
        return;
      }

      const billingPeriodStart = new Date(`${cycleStart}T00:00:00.000Z`);
      const billingPeriodEnd = new Date(selectedCycle.cycleEnd);

      const payload = {
        studentId,
        teacherId,
        month,
        subjects,
        discount,
        arrears,
        bankAccountNo,
        bankName,
        ibanNo,
        accountTitle,
        className,
        billingPeriodStart,
        billingPeriodEnd
      };

      const res = await fetch('/api/invoices/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify(payload)
      });

      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch (_parseErr) {
        data.error = text;
      }

      if (!res.ok) {
        msgEl.innerText = 'Invoice error: ' + (data.error || `${res.status} ${res.statusText}`);
        return;
      }

      if (typeof clearInvoiceForm === 'function') {
        clearInvoiceForm();
      }
      msgEl.innerText = data.message || 'Invoice generated successfully.';
      await Promise.all([loadInvoices(), window.loadDashboardBillingOverview()]);
    } catch (err) {
      msgEl.innerText = 'Unable to send invoice request: ' + err.message;
    }
  };

  window.clearAddStudent = function clearAddStudent() {
    const nameEl = document.getElementById('newStudentName');
    const emailEl = document.getElementById('newStudentEmail');
    const passEl = document.getElementById('newStudentPassword');
    const subEl = document.getElementById('newStudentSubject');
    const joinEl = document.getElementById('newStudentJoiningDate');
    const feeEl = document.getElementById('newStudentFee');
    const msgEl = document.getElementById('studentCreateMsg');
    if (nameEl) nameEl.value = '';
    if (emailEl) emailEl.value = '';
    if (passEl) passEl.value = '';
    if (subEl) subEl.value = '';
    if (joinEl) joinEl.value = getLocalTodayIso();
    if (feeEl) feeEl.value = '';
    if (msgEl) msgEl.innerText = '';
  };

  window.createStudent = async function createStudent() {
    const name = document.getElementById('newStudentName').value.trim();
    const email = document.getElementById('newStudentEmail').value.trim();
    const password = document.getElementById('newStudentPassword').value.trim();
    const subjectName = (document.getElementById('newStudentSubject')?.value || '').trim();
    const joiningDate = (document.getElementById('newStudentJoiningDate')?.value || '').trim();
    const feeRaw = (document.getElementById('newStudentFee')?.value || '').trim();
    const msgEl = document.getElementById('studentCreateMsg');

    if (!name || !email || !password) {
      msgEl.innerText = 'Name, email, and password are required.';
      return;
    }

    const payload = { name, email, password, role: 'student' };
    const hasCustomDate = Boolean(joiningDate && joiningDate !== getLocalTodayIso());
    if (subjectName || feeRaw !== '' || hasCustomDate) {
      payload.studentDetails = [{
        subjectName,
        joiningDate: joiningDate || getLocalTodayIso(),
        packageFee: Number(feeRaw) || 0
      }];
    }

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok) {
        window.clearAddStudent();
        msgEl.innerText = 'Student created and advance billing cycle started. Check Billing Overview or Generate Invoice.';
        await loadAllData();
      } else {
        msgEl.innerText = data.error || data.message || 'Unable to create student.';
      }
    } catch (err) {
      msgEl.innerText = 'Unable to create student: ' + err.message;
    }
  };

  window.clearInvoiceForm = function clearInvoiceForm() {
    document.getElementById('invoiceStudentSelect').value = '';
    document.getElementById('invoiceCycleSelect').value = '';
    const monthEl = document.getElementById('invoiceMonth');
    monthEl.value = '';
    delete monthEl.dataset.autoFilled;
    for (let i = 1; i <= 4; i++) {
      document.getElementById('invSub' + i + 'Name').value = '';
      document.getElementById('invSub' + i + 'Amt').value = '';
    }
    document.getElementById('invoiceDiscount').value = '';
    const ia = document.getElementById('invoiceArrears');
    if (ia) ia.value = '';
    document.getElementById('invoiceBankAccount').value = '';
    document.getElementById('invoiceBankName').value = '';
    document.getElementById('invoiceIbanNo').value = '';
    document.getElementById('invoiceAccountTitle').value = '';
    const ce = document.getElementById('invoiceClass');
    if (ce) ce.value = '';
    document.getElementById('invoiceMsg').innerText = '';
    window.populateInvoiceCycles();
  };

  window.renderStudentStatusSelect = function renderStudentStatusSelect(student) {
    const status = student.enrollmentStatus || 'active';
    const colors = {
      active: 'background:rgba(16,185,129,0.14); color:#059669; border-color:rgba(16,185,129,0.4);',
      stopped: 'background:rgba(245,158,11,0.16); color:#d97706; border-color:rgba(245,158,11,0.45);',
      left: 'background:rgba(239,68,68,0.15); color:#dc2626; border-color:rgba(239,68,68,0.4);'
    };
    const style = `padding:6px 8px; border-radius:8px; font-size:0.8rem; font-weight:600; border:1px solid; ${colors[status] || colors.active}`;
    return `<select class="student-enrollment-select" data-student-id="${escapeHtml(student._id)}" style="${style}">
      <option value="active"${status === 'active' ? ' selected' : ''}>Active (Taking Classes)</option>
      <option value="stopped"${status === 'stopped' ? ' selected' : ''}>Stopped Taking Classes</option>
      <option value="left"${status === 'left' ? ' selected' : ''}>Left</option>
    </select>`;
  };

  window.updateStudentEnrollmentStatus = async function updateStudentEnrollmentStatus(studentId, enrollmentStatus) {
    try {
      const res = await fetch('/api/auth/edit/' + encodeURIComponent(studentId), {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({ enrollmentStatus })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to update student status.');
      const student = (window.students || []).find(function (s) { return s._id === studentId; });
      if (student) student.enrollmentStatus = enrollmentStatus;
      if (typeof renderStudentTable === 'function') renderStudentTable();
      await window.loadDashboardBillingOverview();
    } catch (err) {
      alert(err.message || 'Unable to update student status.');
      if (typeof renderStudentTable === 'function') renderStudentTable();
    }
  };

  document.addEventListener('DOMContentLoaded', function () {
    const studentTableBody = document.getElementById('studentTableBody');
    if (studentTableBody && !studentTableBody.dataset.boundStatusChange) {
      studentTableBody.dataset.boundStatusChange = 'true';
      studentTableBody.addEventListener('change', function (event) {
        const select = event.target.closest('select.student-enrollment-select');
        if (!select) return;
        window.updateStudentEnrollmentStatus(select.dataset.studentId, select.value);
      });
    }
    const joinInput = document.getElementById('newStudentJoiningDate');
    if (joinInput && !joinInput.value) {
      joinInput.value = getLocalTodayIso();
    }
    const monthInput = document.getElementById('invoiceMonth');
    if (monthInput) {
      monthInput.addEventListener('input', function () {
        monthInput.dataset.autoFilled = 'false';
      });
    }
  });
})();
