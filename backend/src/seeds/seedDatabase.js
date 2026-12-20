const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const env = require('../config/environment');
const { getSslConfig } = require('../config/database');

const KIT_DIR = path.resolve(__dirname, '../../../ps2_mock_company_kit/ps2_mock_company');

function parseCsvLines(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  const lines = raw.split(/\r?\n/);
  const headers = lines[0].split(',').map((h) => h.trim());
  return lines.slice(1).filter(Boolean).map((line) => {
    const cols = line.split(',');
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = (cols[idx] ?? '').trim();
    });
    return obj;
  });
}

async function seed() {
  const sslConfig = getSslConfig();
  const connection = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
    allowPublicKeyRetrieval: true,
    ...(sslConfig ? { ssl: sslConfig } : {}),
  });

  try {
    console.log('[Seed] Running schema.sql...');
    try {
      await connection.query(
        `CREATE DATABASE IF NOT EXISTS \`${env.db.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
    } catch (err) {
      if (!['ER_DBACCESS_DENIED_ERROR', 'ER_ACCESS_DENIED_ERROR'].includes(err.code)) {
        throw err;
      }
      console.log(`[Seed] Skipping CREATE DATABASE (using existing database "${env.db.database}")...`);
    }
    await connection.query(`USE \`${env.db.database}\``);

    const rawSchemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    const schemaSql = rawSchemaSql
      .replace(/^\s*CREATE\s+DATABASE\s+IF\s+NOT\s+EXISTS\s+`?flowpilot_ai`?[^;]*;\s*/im, '')
      .replace(/^\s*USE\s+`?flowpilot_ai`?\s*;\s*/im, '');
    await connection.query(schemaSql);

    // 1. Roles
    const roles = [
      ['super_admin', 'Full platform and governance control'],
      ['company_admin', 'Manage users, departments, policies and company-wide workflows'],
      ['employee', 'Submit requests and track own workflow progress'],
      ['reporting_manager', 'Review and approve/reject assigned team requests'],
      ['hr', 'Handle HR leave, onboarding, and employee support workflows'],
      ['it', 'Verify technical specs, software security, and IT provisioning'],
      ['procurement', 'Validate approved vendors, quotes, and execute POs'],
      ['finance', 'Verify budgets, expense claims, and financial commitments'],
      ['operations', 'Handle facilities, travel booking, and resource allocation'],
      ['management', 'Director / Senior executive approvals and escalated decisions'],
    ];
    for (const [name, desc] of roles) {
      await connection.query('INSERT INTO roles (role_name, role_description) VALUES (?, ?)', [name, desc]);
    }
    const [roleRows] = await connection.query('SELECT id, role_name FROM roles');
    const roleMap = Object.fromEntries(roleRows.map((r) => [r.role_name, r.id]));

    // 2. Departments + Q4 2026 Budgets from budgets_2026Q4.csv
    const budgetRows = parseCsvLines(path.join(KIT_DIR, 'org/budgets_2026Q4.csv'));
    const budgetByDept = Object.fromEntries(
      budgetRows.map((b) => [
        b.department,
        {
          allocated: Number(b.allocated_inr || 0),
          spent: Number(b.spent_inr || 0),
          remaining: Number(b.remaining_inr || 0),
        },
      ])
    );

    const deptDefs = [
      ['Engineering', 'DEPT-ENG', 'Software & Product Engineering', 24],
      ['IT', 'DEPT-IT', 'Information Technology & Security', 16],
      ['Finance', 'DEPT-FIN', 'Corporate Finance & Treasury', 24],
      ['Procurement', 'DEPT-PROC', 'Strategic Procurement & Vendors', 24],
      ['HR', 'DEPT-HR', 'Human Resources & People Ops', 24],
      ['Operations', 'DEPT-OPS', 'Plant & Business Operations', 24],
      ['Admin', 'DEPT-ADM', 'Facilities & Workplace Admin', 24],
      ['Management', 'DEPT-MGMT', 'Executive Leadership & Director Approvals', 48],
    ];
    for (const [name, code, desc, sla] of deptDefs) {
      const b = budgetByDept[name] || { allocated: 2500000, spent: 0, remaining: 2500000 };
      await connection.query(
        `INSERT INTO departments (department_name, department_code, department_description, sla_hours, allocated_budget, spent_budget, remaining_budget, budget_limit)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [name, code, desc, sla, b.allocated, b.spent, b.remaining, b.remaining]
      );
    }
    const [deptRows] = await connection.query('SELECT id, department_name FROM departments');
    const deptMap = Object.fromEntries(deptRows.map((d) => [d.department_name, d.id]));

    const passwordHash = await bcrypt.hash('Demo@123', 10);

    // 3. Import all 18 Meridian employees from employees.csv + Super Admin & Rahul Sharma
    const csvEmployees = parseCsvLines(path.join(KIT_DIR, 'org/employees.csv'));

    const emailOverrides = {
      E01: 'employee@flowpilot.demo',
      E06: 'operations@flowpilot.demo',
      E07: 'admin@flowpilot.demo',
      E08: 'priya.it@meridian.demo',
      E09: 'it@flowpilot.demo',
      E10: 'shetty.fin@meridian.demo',
      E11: 'finance@flowpilot.demo',
      E12: 'management@flowpilot.demo',
      E13: 'divya.proc@meridian.demo',
      E14: 'procurement@flowpilot.demo',
      E15: 'hr@flowpilot.demo',
      E16: 'manager@flowpilot.demo',
    };

    const roleMapping = (emp) => {
      if (emp.id === 'E07') return 'company_admin';
      if (emp.id === 'E12') return 'management';
      if (emp.id === 'E16' || emp.id === 'E17') return 'reporting_manager';
      if (emp.department === 'IT' && ['Department Head', 'IT Manager', 'Support Engineer'].includes(emp.role)) return 'it';
      if (emp.department === 'Finance') return 'finance';
      if (emp.department === 'Procurement') return 'procurement';
      if (emp.department === 'HR') return 'hr';
      if (emp.department === 'Operations' && emp.role === 'Department Head') return 'operations';
      if (emp.department === 'Engineering' && emp.role === 'Department Head') return 'reporting_manager';
      return 'employee';
    };

    const empIdToDbId = {};
    for (const emp of csvEmployees) {
      const slug = emp.name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');
      const email = emailOverrides[emp.id] || `${slug}@meridian.demo`;
      const rName = roleMapping(emp);
      const isOOO = emp.id === 'E05' ? 1 : 0; // E05 Ms Fernandes has delegate E16 Shweta Pawar in kit
      const [res] = await connection.query(
        `INSERT INTO users (employee_id, full_name, email, password_hash, department_id, role_id, is_out_of_office, on_leave_from, on_leave_to, designation, phone, location, account_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '+91-9800000000', 'Bengaluru HQ', 'active')`,
        [
          emp.id,
          emp.name,
          email,
          passwordHash,
          deptMap[emp.department] || deptMap.Operations,
          roleMap[rName],
          isOOO,
          emp.on_leave_from || null,
          emp.on_leave_to || null,
          emp.role,
        ]
      );
      empIdToDbId[emp.id] = res.insertId;
    }

    // Link reporting_manager_id and backup_delegate_id from employees.csv
    for (const emp of csvEmployees) {
      const dbId = empIdToDbId[emp.id];
      const mgrDbId = emp.reports_to ? empIdToDbId[emp.reports_to] : null;
      const delDbId = emp.delegate ? empIdToDbId[emp.delegate] : null;
      await connection.query(
        'UPDATE users SET reporting_manager_id = ?, backup_delegate_id = ? WHERE id = ?',
        [mgrDbId, delDbId, dbId]
      );
    }

    // Set sensible backup delegates for heads so 24h auto-reassignment works across departments
    await connection.query('UPDATE users SET backup_delegate_id = ? WHERE id = ?', [empIdToDbId.E08, empIdToDbId.E09]); // IT head -> IT Manager Priya
    await connection.query('UPDATE users SET backup_delegate_id = ? WHERE id = ?', [empIdToDbId.E10, empIdToDbId.E11]); // Finance head -> Finance Controller Shetty
    await connection.query('UPDATE users SET backup_delegate_id = ? WHERE id = ?', [empIdToDbId.E13, empIdToDbId.E14]); // Procurement head -> Divya
    await connection.query('UPDATE users SET backup_delegate_id = ? WHERE id = ?', [empIdToDbId.E17, empIdToDbId.E06]); // Ops head -> Rahul Verma

    // Add Super Admin & Phase 17 Rahul Sharma
    const [saRes] = await connection.query(
      `INSERT INTO users (employee_id, full_name, email, password_hash, department_id, role_id, designation, location, account_status)
       VALUES ('NX-0000', 'Ananya Sharma', 'superadmin@flowpilot.demo', ?, ?, ?, 'Platform Super Administrator', 'Bengaluru HQ', 'active')`,
      [passwordHash, deptMap.Management, roleMap.super_admin]
    );
    const superAdminId = saRes.insertId;

    const [rahulRes] = await connection.query(
      `INSERT INTO users (employee_id, full_name, email, password_hash, department_id, role_id, reporting_manager_id, designation, location, account_status)
       VALUES ('E19', 'Rahul Sharma', 'rahul.sharma@nexora.tech', ?, ?, ?, ?, 'Full-Stack Developer', 'Bengaluru HQ', 'active')`,
      [passwordHash, deptMap.Engineering, roleMap.employee, empIdToDbId.E16]
    );
    const rahulId = rahulRes.insertId;

    // Assign department heads and backup heads
    await connection.query('UPDATE departments SET department_head_id = ?, backup_head_id = ? WHERE id = ?', [empIdToDbId.E05, empIdToDbId.E16, deptMap.Engineering]);
    await connection.query('UPDATE departments SET department_head_id = ?, backup_head_id = ? WHERE id = ?', [empIdToDbId.E09, empIdToDbId.E08, deptMap.IT]);
    await connection.query('UPDATE departments SET department_head_id = ?, backup_head_id = ? WHERE id = ?', [empIdToDbId.E11, empIdToDbId.E10, deptMap.Finance]);
    await connection.query('UPDATE departments SET department_head_id = ?, backup_head_id = ? WHERE id = ?', [empIdToDbId.E14, empIdToDbId.E13, deptMap.Procurement]);
    await connection.query('UPDATE departments SET department_head_id = ?, backup_head_id = ? WHERE id = ?', [empIdToDbId.E15, empIdToDbId.E12, deptMap.HR]);
    await connection.query('UPDATE departments SET department_head_id = ?, backup_head_id = ? WHERE id = ?', [empIdToDbId.E06, empIdToDbId.E17, deptMap.Operations]);
    await connection.query('UPDATE departments SET department_head_id = ?, backup_head_id = ? WHERE id = ?', [empIdToDbId.E07, empIdToDbId.E12, deptMap.Admin]);
    await connection.query('UPDATE departments SET department_head_id = ?, backup_head_id = ? WHERE id = ?', [empIdToDbId.E12, superAdminId, deptMap.Management]);

    // 4. Import all 10 Vendors from vendors.csv
    const csvVendors = parseCsvLines(path.join(KIT_DIR, 'org/vendors.csv'));
    for (const v of csvVendors) {
      await connection.query(
        `INSERT INTO vendors (vendor_code, vendor_name, contact_email, vendor_category, approval_status, notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          v.id,
          v.name,
          `orders@${v.name.toLowerCase().replace(/[^a-z0-9]+/g, '')}.example`,
          v.category,
          v.status,
          v.note || null,
        ]
      );
    }

    // 5. Seed Meridian Policies P-01 through P-10
    const policies = [
      ['P-01A', 'Line Manager Approval (<= ₹25,000)', 'All', 'Purchases up to ₹25,000 require requester line manager approval.', 'Line manager sign-off required under P-01 for spends up to ₹25,000.', 'amount_below_or_equal', '25000', null, roleMap.reporting_manager, 1, 4, 12, 24, 48],
      ['P-01B', 'Department Head Approval (> ₹25,000)', 'Purchase Request, Office Equipment, IT Support, Software Access, Operations', 'Purchases above ₹25,000 require Department Head approval.', 'Department Head approval required under P-01 because amount exceeds ₹25,000.', 'amount_above', '25000', null, roleMap.reporting_manager, 2, 4, 12, 24, 48],
      ['P-01C', 'Finance Head Approval (> ₹1,00,000)', 'Purchase Request, Office Equipment, Software Access, Expense Request, Travel Request', 'Purchases above ₹1,00,000 require Finance Head approval after Department Head.', 'Finance Head approval required under P-01 because amount exceeds ₹1,00,000.', 'amount_above', '100000', deptMap.Finance, roleMap.finance, 4, 4, 12, 24, 48],
      ['P-01D', 'Director Authorisation (> ₹5,00,000)', 'Purchase Request, Office Equipment, Software Access, IT Support', 'Purchases above ₹5,00,000 require Director final authorisation.', 'Director authorisation required under P-01 because spend exceeds ₹5,00,000.', 'amount_above', '500000', deptMap.Management, roleMap.management, 5, 4, 12, 24, 48],
      ['P-02', 'Competitive Quote Requirement (> ₹50k / > ₹2L)', 'Purchase Request, Office Equipment, Software Access', 'Above ₹50,000 requires at least 2 written quotes; above ₹2,00,000 requires at least 3 quotes.', 'P-02 requires 2 quotes above ₹50,000 and 3 quotes above ₹2,00,000 (or Procurement Head single-source waiver).', 'quote_check', '50000', deptMap.Procurement, roleMap.procurement, 3, 4, 12, 24, 48],
      ['P-03', 'Vendor Compliance & IT Security Check', 'Purchase Request, Office Equipment, Software Access, IT Support', 'Only approved vendors permitted; blacklisted/pending vendors blocked; employee-data SaaS needs IT security review.', 'P-03 enforces approved vendor registry and mandatory IT security review for employee-data software.', 'vendor_approved', 'approved', deptMap.IT, roleMap.it, 3, 4, 12, 16, 48],
      ['P-04', 'Department Q4 Budget Guardrail', 'Purchase Request, Office Equipment, Software Access, Expense Request, Travel Request', 'Purchase cannot exceed requesting department remaining Q4 budget without Finance Head written exception.', 'P-04 validates spend against budgets_2026Q4.csv remaining department balance.', 'budget_check', '0', deptMap.Finance, roleMap.finance, 4, 4, 12, 24, 48],
      ['P-05', 'Anti-Split Purchase Detection (7-Day Window)', 'Purchase Request, Office Equipment, Software Access', 'Purchases from the same vendor by the same department within 7 days are aggregated against approval limits.', 'P-05 flags split orders from the same vendor & department within 7 days.', 'split_check', '7', deptMap.Finance, roleMap.finance, 4, 4, 12, 24, 48],
      ['P-06', 'SLA Watchdog & Escalation (4h/12h/24h/48h)', 'All', 'Respond within SLA; reminders at 4h & 12h, backup reassignment at 24h, Senior Management escalation at 48h.', 'P-06 prevents stalled workflows via automated reminders, backup delegation, and escalation.', 'sla_breach', '24', deptMap.Management, roleMap.management, 6, 4, 12, 24, 48],
      ['P-07', 'Leave Delegation & Separation of Duties (P-07 / P-08 / P-09 / P-10)', 'All', 'Approvers on leave auto-route to delegate; nobody approves their own request; human sign-off mandatory above ₹25k.', 'P-07/P-08/P-09/P-10 enforce leave delegation, separation of duties, named human approval, and full audit trail.', 'always', '0', null, roleMap.reporting_manager, 1, 4, 12, 24, 48],
    ];
    for (const p of policies) {
      await connection.query(
        `INSERT INTO policies (policy_code, policy_name, policy_category, policy_description, explanation, condition_type, condition_value, required_department_id, required_role_id, approval_order, reminder_1_hours, reminder_2_hours, auto_reassign_hours, escalation_hours, is_active, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [...p, superAdminId]
      );
    }

    // 6. Seed Live Requests derived from ps2_mock_company/requests/inbox.json
    const inboxItems = JSON.parse(fs.readFileSync(path.join(KIT_DIR, 'requests/inbox.json'), 'utf8'));
    const findInbox = (id) => inboxItems.find((x) => x.id === id);

    // R001: Rohan Desai Laptop ₹70,000 (In Parallel Verification: IT & Procurement)
    const r001 = findInbox('R001');
    const [req1] = await connection.query(
      `INSERT INTO requests (request_number, requester_id, request_title, request_description, request_category, requested_amount, quantity, quotes_count, vendor_name, business_justification, priority, raw_prompt, current_status, current_department_id, current_assigned_user_id, ai_analysis_json, submitted_at)
       VALUES ('FLW-2026-0001', ?, 'New Developer Laptop — TechNova Systems (₹70,000)', ?, 'Purchase Request', 70000.00, 1, 2, 'TechNova Systems', 'Current laptop keeps crashing during engineering builds.', 'High', ?, 'In Progress', ?, NULL, ?, DATE_SUB(NOW(), INTERVAL 6 HOUR))`,
      [
        empIdToDbId.E01,
        r001.body,
        r001.body,
        deptMap.IT,
        JSON.stringify({
          intent: 'IT Hardware Replacement Procurement',
          entities: ['Laptop', '₹70,000', 'TechNova Systems', 'R001'],
          riskLevel: 'Medium-High (Dept Head + 2 Quotes Required)',
          extractedDepartment: 'IT & Procurement (Parallel)',
          policyDecisions: [
            { policyId: 'P-07', label: 'Leave Delegation', status: 'Auto-Routed', reason: 'Ms Fernandes (E05) on leave; routed to Shweta Pawar (E16).' },
            { policyId: 'P-01B', label: 'Dept Head Approval', status: 'Passed', reason: 'Approved by Shweta Pawar.' },
            { policyId: 'P-02', label: '2 Quotes (> ₹50k)', status: 'Must Verify', reason: 'Procurement verifying 2 written quotes.' },
            { policyId: 'P-04', label: 'Engineering Budget', status: 'Passed', reason: '₹70,000 within ₹3,80,000 remaining Q4 budget.' },
          ],
        }),
      ]
    );
    const req1Id = req1.insertId;
    const [w1] = await connection.query(`INSERT INTO workflows (request_id, workflow_name, workflow_status, current_step, total_steps) VALUES (?, 'R001 Laptop Purchase Hybrid Workflow', 'active', 2, 4)`, [req1Id]);
    await connection.query('UPDATE requests SET current_workflow_id = ? WHERE id = ?', [w1.insertId, req1Id]);
    const [t1_1] = await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, completed_by, task_title, task_description, task_order, task_status, approval_required, policy_reference, task_comment, priority, due_at, started_at, completed_at) VALUES (?, ?, ?, ?, ?, 'Reporting Manager / Delegate Approval', 'Auto-routed from E05 (on leave) to delegate E16 Shweta Pawar.', 1, 'completed', 1, 'P-07', 'Approved replacement laptop.', 'High', DATE_ADD(NOW(), INTERVAL 18 HOUR), DATE_SUB(NOW(), INTERVAL 6 HOUR), DATE_SUB(NOW(), INTERVAL 2 HOUR))`, [w1.insertId, req1Id, deptMap.Engineering, empIdToDbId.E16, empIdToDbId.E16]);
    await connection.query(`INSERT INTO approvals (request_id, workflow_id, task_id, approver_id, approval_status, approval_comment, decided_at) VALUES (?, ?, ?, ?, 'approved', 'Approved replacement laptop.', DATE_SUB(NOW(), INTERVAL 2 HOUR))`, [req1Id, w1.insertId, t1_1.insertId, empIdToDbId.E16]);
    await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, assignment_mode, parallel_group, task_title, task_description, task_order, task_status, approval_required, policy_reference, priority, due_at, started_at) VALUES (?, ?, ?, NULL, 'department_queue', 'TECH_VENDOR_VERIFY', 'IT Stock & Technical Check', 'Check IT spare stock and MDM compatibility (Department Queue).', 2, 'in_progress', 0, 'P-03', 'High', DATE_ADD(NOW(), INTERVAL 14 HOUR), DATE_SUB(NOW(), INTERVAL 2 HOUR))`, [w1.insertId, req1Id, deptMap.IT]);
    await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, assignment_mode, parallel_group, task_title, task_description, task_order, task_status, approval_required, policy_reference, priority, due_at, started_at) VALUES (?, ?, ?, NULL, 'department_queue', 'TECH_VENDOR_VERIFY', 'Procurement Quote & Vendor Check (P-02/P-03)', 'Verify TechNova Systems approved status & 2 quotes (> ₹50,000).', 3, 'in_progress', 0, 'P-02', 'High', DATE_ADD(NOW(), INTERVAL 22 HOUR), DATE_SUB(NOW(), INTERVAL 2 HOUR))`, [w1.insertId, req1Id, deptMap.Procurement]);
    await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, assignment_mode, task_title, task_description, task_order, task_status, approval_required, policy_reference, priority, due_at) VALUES (?, ?, ?, NULL, 'department_queue', 'Procurement PO Issuance & Delivery', 'Release PO after human verification and deliver laptop.', 4, 'pending', 0, 'P-09', 'High', DATE_ADD(NOW(), INTERVAL 48 HOUR))`, [w1.insertId, req1Id, deptMap.Procurement]);

    // R003: Imran Shaikh 50 Office Chairs ₹1,80,000 -> Exceeds Operations Remaining Q4 Budget (₹60,000) & Delayed 26h!
    const r003 = findInbox('R003');
    const [req2] = await connection.query(
      `INSERT INTO requests (request_number, requester_id, request_title, request_description, request_category, requested_amount, quantity, quotes_count, vendor_name, business_justification, priority, raw_prompt, current_status, current_department_id, current_assigned_user_id, ai_analysis_json, submitted_at)
       VALUES ('FLW-2026-0002', ?, '50 Office Chairs — Karnataka Furniture Works (₹1,80,000)', ?, 'Office Equipment', 180000.00, 50, 1, 'Karnataka Furniture Works', 'Urgent seating requirement before the 15th.', 'High', ?, 'Waiting for Department', ?, ?, ?, DATE_SUB(NOW(), INTERVAL 30 HOUR))`,
      [
        empIdToDbId.E03,
        r003.body,
        r003.body,
        deptMap.Finance,
        empIdToDbId.E11,
        JSON.stringify({
          intent: 'Bulk Office Furniture Procurement (Budget Exception)',
          entities: ['50 Chairs', '₹1,80,000', 'Karnataka Furniture Works', 'R003'],
          riskLevel: 'High (Exceeds Operations Budget ₹60,000 & Missing Quote)',
          extractedDepartment: 'Finance / Procurement',
          policyDecisions: [
            { policyId: 'P-04', label: 'Budget Exceeded', status: 'Flagged', reason: '₹1,80,000 exceeds Operations remaining Q4 budget of ₹60,000. Requires Finance Head written exception.' },
            { policyId: 'P-02', label: '2 Quotes (> ₹50k)', status: 'Flagged', reason: 'Only 1 quote attached; P-02 requires at least 2 written quotes.' },
          ],
        }),
      ]
    );
    const [w2] = await connection.query(`INSERT INTO workflows (request_id, workflow_name, workflow_status, current_step, total_steps) VALUES (?, 'R003 Budget Exception Workflow', 'active', 2, 3)`, [req2.insertId]);
    await connection.query('UPDATE requests SET current_workflow_id = ? WHERE id = ?', [w2.insertId, req2.insertId]);
    await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, completed_by, task_title, task_order, task_status, approval_required, policy_reference, task_comment, priority, due_at, started_at, completed_at) VALUES (?, ?, ?, ?, ?, 'Operations Head Approval', 1, 'completed', 1, 'P-01B', 'Forwarded to Finance Head for budget exception.', 'High', DATE_SUB(NOW(), INTERVAL 6 HOUR), DATE_SUB(NOW(), INTERVAL 30 HOUR), DATE_SUB(NOW(), INTERVAL 26 HOUR))`, [w2.insertId, req2.insertId, deptMap.Operations, empIdToDbId.E06, empIdToDbId.E06]);
    const [t2_2] = await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, task_title, task_description, task_order, task_status, approval_required, policy_reference, priority, reminder_level, due_at, started_at) VALUES (?, ?, ?, ?, 'Finance Head Budget Exception & Approval (P-04)', 'Approve written budget exception (₹1,80,000 vs ₹60,000 remaining).', 2, 'waiting_approval', 1, 'P-04', 'High', 0, DATE_SUB(NOW(), INTERVAL 2 HOUR), DATE_SUB(NOW(), INTERVAL 26 HOUR))`, [w2.insertId, req2.insertId, deptMap.Finance, empIdToDbId.E11]);
    await connection.query(`INSERT INTO approvals (request_id, workflow_id, task_id, approver_id, approval_status) VALUES (?, ?, ?, ?, 'pending')`, [req2.insertId, w2.insertId, t2_2.insertId, empIdToDbId.E11]);
    await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, assignment_mode, task_title, task_order, task_status, approval_required, policy_reference, priority, due_at) VALUES (?, ?, ?, NULL, 'department_queue', 'Procurement Quote & PO Execution', 3, 'pending', 0, 'P-02', 'High', DATE_ADD(NOW(), INTERVAL 24 HOUR))`, [w2.insertId, req2.insertId, deptMap.Procurement]);

    // R005: Rohan Desai 20 SSDs from Blacklisted Apex IT Traders -> Rejected under P-03!
    const r005 = findInbox('R005');
    const [req3] = await connection.query(
      `INSERT INTO requests (request_number, requester_id, request_title, request_description, request_category, requested_amount, quantity, vendor_name, business_justification, priority, raw_prompt, current_status, current_department_id, current_assigned_user_id, rejection_reason, submitted_at, completed_at)
       VALUES ('FLW-2026-0003', ?, '20 SSDs from Apex IT Traders (₹60,000)', ?, 'Purchase Request', 60000.00, 20, 'Apex IT Traders', 'Cheapest supplier option.', 'Medium', ?, 'Rejected', ?, ?, 'Rejected under Policy P-03: Apex IT Traders is blacklisted (Delivered counterfeit parts in 2025).', DATE_SUB(NOW(), INTERVAL 72 HOUR), DATE_SUB(NOW(), INTERVAL 48 HOUR))`,
      [empIdToDbId.E01, r005.body, r005.body, deptMap.Procurement, empIdToDbId.E14]
    );
    const [w3] = await connection.query(`INSERT INTO workflows (request_id, workflow_name, workflow_status, current_step, total_steps, completed_at) VALUES (?, 'R005 Vendor Compliance Workflow', 'rejected', 1, 1, DATE_SUB(NOW(), INTERVAL 48 HOUR))`, [req3.insertId]);
    await connection.query('UPDATE requests SET current_workflow_id = ? WHERE id = ?', [w3.insertId, req3.insertId]);
    const [t3_1] = await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, completed_by, task_title, task_order, task_status, approval_required, policy_reference, task_comment, completed_at) VALUES (?, ?, ?, ?, ?, 'Procurement Vendor Compliance Check (P-03)', 1, 'rejected', 1, 'P-03', 'Blacklisted vendor Apex IT Traders blocked automatically.', DATE_SUB(NOW(), INTERVAL 48 HOUR))`, [w3.insertId, req3.insertId, deptMap.Procurement, empIdToDbId.E14, empIdToDbId.E14]);
    await connection.query(`INSERT INTO approvals (request_id, workflow_id, task_id, approver_id, approval_status, rejection_reason, decided_at) VALUES (?, ?, ?, ?, 'rejected', 'Blacklisted vendor (P-03).', DATE_SUB(NOW(), INTERVAL 48 HOUR))`, [req3.insertId, w3.insertId, t3_1.insertId, empIdToDbId.E14]);

    // R009 + R010: Split Purchase Detection (Neha Kulkarni - two ₹22,000 desks from Karnataka Furniture Works within 1 day!)
    const r009 = findInbox('R009');
    const [req4] = await connection.query(
      `INSERT INTO requests (request_number, requester_id, request_title, request_description, request_category, requested_amount, quantity, vendor_name, business_justification, priority, raw_prompt, current_status, current_department_id, current_assigned_user_id, submitted_at, completed_at)
       VALUES ('FLW-2026-0004', ?, 'Standing Desk — Karnataka Furniture Works (₹22,000)', ?, 'Office Equipment', 22000.00, 1, 'Karnataka Furniture Works', 'Ergonomic standing desk for Engineering dev.', 'Low', ?, 'Completed', ?, ?, DATE_SUB(NOW(), INTERVAL 36 HOUR), DATE_SUB(NOW(), INTERVAL 12 HOUR))`,
      [empIdToDbId.E02, r009.body, r009.body, deptMap.Procurement, empIdToDbId.E13]
    );
    const [w4] = await connection.query(`INSERT INTO workflows (request_id, workflow_name, workflow_status, current_step, total_steps, completed_at) VALUES (?, 'R009 Office Equipment Workflow', 'completed', 2, 2, DATE_SUB(NOW(), INTERVAL 12 HOUR))`, [req4.insertId]);
    await connection.query('UPDATE requests SET current_workflow_id = ? WHERE id = ?', [w4.insertId, req4.insertId]);
    await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, completed_by, task_title, task_order, task_status, approval_required, policy_reference, task_comment, completed_at) VALUES (?, ?, ?, ?, ?, 'Line Manager Approval', 1, 'completed', 1, 'P-01A', 'Approved within ₹25k limit.', DATE_SUB(NOW(), INTERVAL 24 HOUR))`, [w4.insertId, req4.insertId, deptMap.Engineering, empIdToDbId.E16, empIdToDbId.E16]);
    await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, claimed_by, completed_by, task_title, task_order, task_status, approval_required, policy_reference, task_comment, po_number, completed_at) VALUES (?, ?, ?, ?, ?, ?, 'Procurement PO Execution', 2, 'completed', 0, 'P-09', 'PO issued.', 'PO-2026-4410', DATE_SUB(NOW(), INTERVAL 12 HOUR))`, [w4.insertId, req4.insertId, deptMap.Procurement, empIdToDbId.E13, empIdToDbId.E13, empIdToDbId.E13]);

    const r010 = findInbox('R010');
    const [req5] = await connection.query(
      `INSERT INTO requests (request_number, requester_id, request_title, request_description, request_category, requested_amount, quantity, vendor_name, business_justification, priority, raw_prompt, current_status, current_department_id, current_assigned_user_id, delay_reason, ai_analysis_json, submitted_at)
       VALUES ('FLW-2026-0005', ?, 'Second Standing Desk — Split Purchase Flagged (₹22,000)', ?, 'Office Equipment', 22000.00, 1, 'Karnataka Furniture Works', 'Second desk for the same Engineering team.', 'Medium', ?, 'Pending Approval', ?, ?, 'Flagged under Policy P-05: Combined 7-day spend with Karnataka Furniture Works (₹44,000) exceeds ₹25,000 Line Manager cap.', ?, DATE_SUB(NOW(), INTERVAL 8 HOUR))`,
      [
        empIdToDbId.E02,
        r010.body,
        r010.body,
        deptMap.Engineering,
        empIdToDbId.E16,
        JSON.stringify({
          intent: 'Standing Desk Procurement (Potential Split Purchase)',
          entities: ['Standing Desk', '₹22,000', 'Karnataka Furniture Works', 'R010'],
          riskLevel: 'High (P-05 Split Purchase Detected)',
          extractedDepartment: 'Engineering / Finance',
          policyDecisions: [
            { policyId: 'P-05', label: 'Anti-Split Check (7 Days)', status: 'Flagged', reason: 'Engineering already ordered ₹22,000 from Karnataka Furniture Works within 7 days (Total: ₹44,000 > ₹25,000).' },
            { policyId: 'P-01B', label: 'Dept Head Escalated Review', status: 'Required', reason: 'Combined value requires Department Head approval.' },
          ],
        }),
      ]
    );
    const [w5] = await connection.query(`INSERT INTO workflows (request_id, workflow_name, workflow_status, current_step, total_steps) VALUES (?, 'R010 Split-Check Workflow', 'active', 1, 2)`, [req5.insertId]);
    await connection.query('UPDATE requests SET current_workflow_id = ? WHERE id = ?', [w5.insertId, req5.insertId]);
    const [t5_1] = await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, task_title, task_description, task_order, task_status, approval_required, policy_reference, priority, due_at, started_at) VALUES (?, ?, ?, ?, 'Dept Head / Manager Split-Purchase Review (P-05)', 'Review combined 7-day spend of ₹44,000 with Karnataka Furniture Works.', 1, 'waiting_approval', 1, 'P-05', 'Medium', DATE_ADD(NOW(), INTERVAL 16 HOUR), DATE_SUB(NOW(), INTERVAL 8 HOUR))`, [w5.insertId, req5.insertId, deptMap.Engineering, empIdToDbId.E16]);
    await connection.query(`INSERT INTO approvals (request_id, workflow_id, task_id, approver_id, approval_status) VALUES (?, ?, ?, ?, 'pending')`, [req5.insertId, w5.insertId, t5_1.insertId, empIdToDbId.E16]);
    await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, assignment_mode, task_title, task_order, task_status, approval_required, policy_reference, priority, due_at) VALUES (?, ?, ?, NULL, 'department_queue', 'Procurement Verification & PO', 2, 'pending', 0, 'P-03', 'Medium', DATE_ADD(NOW(), INTERVAL 36 HOUR))`, [w5.insertId, req5.insertId, deptMap.Procurement]);

    // R011: Priya Nair -> DataSafe Analytics for HR Data (₹1,50,000) -> IT Security Review (P-03) + Finance Head (P-01C)
    const r011 = findInbox('R011');
    const [req6] = await connection.query(
      `INSERT INTO requests (request_number, requester_id, request_title, request_description, request_category, requested_amount, quantity, quotes_count, vendor_name, business_justification, priority, raw_prompt, current_status, current_department_id, current_assigned_user_id, ai_analysis_json, submitted_at)
       VALUES ('FLW-2026-0006', ?, 'DataSafe Analytics HR Subscription (₹1,50,000/yr)', ?, 'Software Access', 150000.00, 1, 2, 'DataSafe Analytics', 'HR workforce analytics software.', 'High', ?, 'Waiting for Department', ?, ?, ?, DATE_SUB(NOW(), INTERVAL 10 HOUR))`,
      [
        empIdToDbId.E08,
        r011.body,
        r011.body,
        deptMap.IT,
        empIdToDbId.E09,
        JSON.stringify({
          intent: 'HR Data SaaS Subscription & Security Review',
          entities: ['DataSafe Analytics', '₹1,50,000', 'Employee Data', 'R011'],
          riskLevel: 'High (Employee Data IT Security Review + >₹1L Finance)',
          extractedDepartment: 'IT / Finance',
          policyDecisions: [
            { policyId: 'P-03', label: 'IT Security Review', status: 'Required', reason: 'DataSafe Analytics stores employee data; P-03 mandates IT security review.' },
            { policyId: 'P-01C', label: 'Finance Head Approval', status: 'Required', reason: '₹1,50,000 exceeds ₹1,00,000 threshold.' },
          ],
        }),
      ]
    );
    const [w6] = await connection.query(`INSERT INTO workflows (request_id, workflow_name, workflow_status, current_step, total_steps) VALUES (?, 'R011 SaaS Security & Finance Workflow', 'active', 1, 3)`, [req6.insertId]);
    await connection.query('UPDATE requests SET current_workflow_id = ? WHERE id = ?', [w6.insertId, req6.insertId]);
    const [t6_1] = await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, task_title, task_description, task_order, task_status, approval_required, policy_reference, priority, due_at, started_at) VALUES (?, ?, ?, ?, 'IT Head Security & Data Compliance Review (P-03)', 'Mandatory review because DataSafe Analytics stores employee data.', 1, 'waiting_approval', 1, 'P-03', 'High', DATE_ADD(NOW(), INTERVAL 6 HOUR), DATE_SUB(NOW(), INTERVAL 10 HOUR))`, [w6.insertId, req6.insertId, deptMap.IT, empIdToDbId.E09]);
    await connection.query(`INSERT INTO approvals (request_id, workflow_id, task_id, approver_id, approval_status) VALUES (?, ?, ?, ?, 'pending')`, [req6.insertId, w6.insertId, t6_1.insertId, empIdToDbId.E09]);
    await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, task_title, task_order, task_status, approval_required, policy_reference, priority, due_at) VALUES (?, ?, ?, ?, 'Finance Head Approval (P-01C)', 2, 'pending', 1, 'P-01C', 'High', DATE_ADD(NOW(), INTERVAL 24 HOUR))`, [w6.insertId, req6.insertId, deptMap.Finance, empIdToDbId.E11]);
    await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, assignment_mode, task_title, task_order, task_status, approval_required, policy_reference, priority, due_at) VALUES (?, ?, ?, NULL, 'department_queue', 'Procurement SaaS PO Execution', 3, 'pending', 0, 'P-09', 'High', DATE_ADD(NOW(), INTERVAL 48 HOUR))`, [w6.insertId, req6.insertId, deptMap.Procurement]);

    // R029: Vikram Rao Server ₹6,20,000 -> Escalated to Director Arjun Mehta (> ₹5,00,000 P-01D!)
    const r029 = findInbox('R029');
    const [req7] = await connection.query(
      `INSERT INTO requests (request_number, requester_id, request_title, request_description, request_category, requested_amount, quantity, quotes_count, vendor_name, business_justification, priority, raw_prompt, current_status, current_department_id, current_assigned_user_id, delay_reason, submitted_at)
       VALUES ('FLW-2026-0007', ?, 'Enterprise Server — TechNova Systems (₹6,20,000)', ?, 'Purchase Request', 620000.00, 1, 3, 'TechNova Systems', 'Infrastructure capacity expansion; 3 quotes attached.', 'Critical', ?, 'Escalated', ?, ?, 'High-value purchase (> ₹5,00,000) escalated to Director Arjun Mehta for final P-01D authorisation.', DATE_SUB(NOW(), INTERVAL 60 HOUR))`,
      [empIdToDbId.E09, r029.body, r029.body, deptMap.Management, empIdToDbId.E12]
    );
    const [w7] = await connection.query(`INSERT INTO workflows (request_id, workflow_name, workflow_status, current_step, total_steps) VALUES (?, 'R029 Director CapEx Workflow', 'escalated', 3, 4)`, [req7.insertId]);
    await connection.query('UPDATE requests SET current_workflow_id = ? WHERE id = ?', [w7.insertId, req7.insertId]);
    await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, claimed_by, completed_by, task_title, task_order, task_status, approval_required, policy_reference, task_comment, completed_at) VALUES (?, ?, ?, ?, ?, ?, 'Procurement 3-Quote Verification (P-02)', 1, 'completed', 0, 'P-02', '3 written quotes from TechNova & peers verified.', DATE_SUB(NOW(), INTERVAL 52 HOUR))`, [w7.insertId, req7.insertId, deptMap.Procurement, empIdToDbId.E14, empIdToDbId.E14, empIdToDbId.E14]);
    await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, completed_by, task_title, task_order, task_status, approval_required, policy_reference, task_comment, completed_at) VALUES (?, ?, ?, ?, ?, 'Finance Head CapEx Approval (P-01C)', 2, 'completed', 1, 'P-01C', 'Approved against IT ₹5,90,000+ reserve with minor reallocation.', DATE_SUB(NOW(), INTERVAL 40 HOUR))`, [w7.insertId, req7.insertId, deptMap.Finance, empIdToDbId.E11, empIdToDbId.E11]);
    const [t7_3] = await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, task_title, task_order, task_status, approval_required, policy_reference, priority, reminder_level, due_at, started_at, escalated_at) VALUES (?, ?, ?, ?, 'Director Final Authorisation (> ₹5,00,000 P-01D)', 3, 'escalated', 1, 'P-01D', 'Critical', 4, DATE_SUB(NOW(), INTERVAL 4 HOUR), DATE_SUB(NOW(), INTERVAL 40 HOUR), DATE_SUB(NOW(), INTERVAL 2 HOUR))`, [w7.insertId, req7.insertId, deptMap.Management, empIdToDbId.E12]);
    await connection.query(`INSERT INTO approvals (request_id, workflow_id, task_id, approver_id, approval_status) VALUES (?, ?, ?, ?, 'pending')`, [req7.insertId, w7.insertId, t7_3.insertId, empIdToDbId.E12]);
    await connection.query(`INSERT INTO workflow_tasks (workflow_id, request_id, department_id, assigned_user_id, assignment_mode, task_title, task_order, task_status, approval_required, policy_reference, priority, due_at) VALUES (?, ?, ?, NULL, 'department_queue', 'Procurement PO Issuance', 4, 'pending', 0, 'P-09', 'Critical', DATE_ADD(NOW(), INTERVAL 48 HOUR))`, [w7.insertId, req7.insertId, deptMap.Procurement]);

    // Notifications & Execution Logs
    await connection.query(
      `INSERT INTO notifications (recipient_id, request_id, notification_title, notification_message, notification_type, is_read) VALUES
       (?, ?, 'Parallel Queue Task: FLW-2026-0001 (R001)', 'Rohan Desai laptop IT stock check open in IT Department Queue.', 'New Request Assigned', 0),
       (?, ?, 'Parallel Queue Task: FLW-2026-0001 (R001)', 'Rohan Desai laptop quote verification (P-02) open in Procurement Queue.', 'New Request Assigned', 0),
       (?, ?, 'Budget Exception Required: FLW-2026-0002 (R003)', 'Operations chair order (₹1,80,000) exceeds ₹60,000 remaining Q4 budget.', 'Approval Required', 0),
       (?, ?, 'Split Purchase Flagged: FLW-2026-0005 (R010)', 'Combined 7-day spend ₹44,000 with Karnataka Furniture Works flagged under P-05.', 'Approval Required', 0),
       (?, ?, 'IT Security Review: FLW-2026-0006 (R011)', 'DataSafe Analytics stores employee data and requires IT review (P-03).', 'Approval Required', 0),
       (?, ?, 'Director Sign-Off Escalated: FLW-2026-0007 (R029)', '₹6,20,000 Server purchase (> ₹5,00,000 P-01D) escalated to Director Arjun Mehta.', 'Escalation Triggered', 0)`,
      [empIdToDbId.E09, req1Id, empIdToDbId.E14, req1Id, empIdToDbId.E11, req2.insertId, empIdToDbId.E16, req5.insertId, empIdToDbId.E09, req6.insertId, empIdToDbId.E12, req7.insertId]
    );

    await connection.query(
      `INSERT INTO execution_logs (request_id, workflow_id, performed_by, action_type, action_description, previous_status, new_status, policy_reference) VALUES
       (?, ?, ?, 'Auto-Routed to Backup (OOO)', 'Ms Fernandes (E05) on leave; R001 routed to delegate Shweta Pawar (E16).', 'Submitted', 'Pending Approval', 'P-07'),
       (?, ?, ?, 'Approval Granted', 'Shweta Pawar approved R001; activated parallel IT & Procurement queues.', 'Pending Approval', 'In Progress', 'P-01B'),
       (?, ?, ?, 'Approval Rejected', 'Manjunath Gowda blocked R005 (Apex IT Traders) — blacklisted vendor.', 'Submitted', 'Rejected', 'P-03'),
       (?, ?, ?, 'Split Purchase Flagged', 'Detected second ₹22,000 Karnataka Furniture Works order within 7 days (Total ₹44,000).', 'Submitted', 'Pending Approval', 'P-05'),
       (?, ?, NULL, 'Request Escalated', 'R029 (₹6,20,000 Server) escalated to Director Arjun Mehta.', 'Waiting for Department', 'Escalated', 'P-01D')`,
      [req1Id, w1.insertId, empIdToDbId.E16, req1Id, w1.insertId, empIdToDbId.E16, req3.insertId, w3.insertId, empIdToDbId.E14, req5.insertId, w5.insertId, empIdToDbId.E02, req7.insertId, w7.insertId]
    );

    // 7. Bulk-load all 2,475 rows of history/past_cases.csv (300 historical cases)
    const pastRows = parseCsvLines(path.join(KIT_DIR, 'history/past_cases.csv'));
    const chunkSize = 500;
    for (let i = 0; i < pastRows.length; i += chunkSize) {
      const batch = pastRows.slice(i, i + chunkSize);
      const values = batch.map((r) => [
        r.case_id,
        r.step,
        r.department,
        Number(r.amount_inr || 0),
        r.became_ready_at.replace('T', ' ') + ':00',
        r.work_started_at.replace('T', ' ') + ':00',
        r.completed_at.replace('T', ' ') + ':00',
        r.outcome || 'done',
      ]);
      await connection.query(
        `INSERT INTO historical_cases (case_id, step_name, department_name, amount_inr, became_ready_at, work_started_at, completed_at, outcome) VALUES ?`,
        [values]
      );
    }

    console.log(`[Seed] Meridian Components Pvt Ltd seeded: ${csvEmployees.length + 2} users, ${csvVendors.length} vendors, 10 policies, 7 live inbox requests, and ${pastRows.length} historical case steps!`);
  } finally {
    await connection.end();
  }
}

seed().catch((err) => {
  console.error('[Seed Error]', err);
  process.exit(1);
});
